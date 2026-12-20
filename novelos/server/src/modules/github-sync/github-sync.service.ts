import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';
import type { BindGithubProjectDto } from '@server/root/modules/github-sync/dto/bind-github-project.dto';
import type { CreateGithubRepositoryDto } from '@server/root/modules/github-sync/dto/create-github-repository.dto';
import type { GithubSyncDirection } from '@server/root/modules/github-sync/dto/run-github-sync.dto';
import { GithubApiClientService } from '@server/root/modules/github-sync/github-api-client.service';
import { GithubApiError } from '@server/root/modules/github-sync/github-api.error';
import {
  assertGithubSyncNotDiverged,
  publicGithubBinding,
} from '@server/root/modules/github-sync/github-binding.util';
import { GithubConnectionService } from '@server/root/modules/github-sync/github-connection.service';
import { GithubPluginHandoffService } from '@server/root/modules/github-sync/github-plugin-handoff.service';
import {
  assertNoUnownedGithubOverwrite,
  buildGithubFileSet,
  buildGithubPushPreview,
  normalizeRootPath,
  readGithubManifestRecords,
} from '@server/root/modules/github-sync/github-sync-files.util';
import {
  assertGithubManifestProject,
  remoteGithubManifest,
  requiredGithubManifest,
} from '@server/root/modules/github-sync/github-sync-manifest.util';
import { buildGithubPullPreview } from '@server/root/modules/github-sync/github-sync-preview.util';
import { GithubSyncDataAccess } from '@server/root/modules/github-sync/github-sync.data-access';
import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';

@Injectable()
export class GithubSyncService {
  constructor(
    private readonly auth: AuthService,
    private readonly connections: GithubConnectionService,
    private readonly data: GithubSyncDataAccess,
    private readonly github: GithubApiClientService,
    private readonly pluginHandoffs: GithubPluginHandoffService,
    private readonly workspace: WorkspaceSyncService,
  ) {}

  async listRepositories(request: Request) {
    const user = await this.auth.requireAuthor(request);
    return this.github.listRepositories(
      await this.connections.getAccessToken(user.id),
    );
  }

  async createRepository(request: Request, input: CreateGithubRepositoryDto) {
    const user = await this.auth.requireAuthor(request);
    const repository = await this.github.createRepository(
      await this.connections.getAccessToken(user.id),
      {
        name: input.name.trim(),
        description: input.description?.trim(),
        isPrivate: input.isPrivate,
      },
    );
    return repository;
  }

  async getBinding(request: Request, projectRef: string) {
    const user = await this.auth.requireAuthor(request);
    return this.getBindingForUser(user.id, projectRef);
  }

  async getBindingForUser(userId: string, projectRef: string) {
    const project = await this.workspace.projectForUser(userId, projectRef);
    return {
      project,
      binding: publicGithubBinding(
        await this.data.getBinding(userId, project.id),
      ),
    };
  }

  async bind(request: Request, projectRef: string, dto: BindGithubProjectDto) {
    const user = await this.auth.requireAuthor(request);
    const project = await this.workspace.projectForUser(user.id, projectRef);
    const token = await this.connections.getAccessToken(user.id);
    const repository = await this.github.getRepository(token, dto.repositoryId);
    const branch = dto.branch.trim();
    if (!branch) throw new BadRequestException('GITHUB_BRANCH_REQUIRED');
    await this.github.getHead(token, repository.owner, repository.name, branch);
    const rootPath = normalizeRootPath(dto.rootPath ?? '');
    const existing = await this.data.getBinding(user.id, project.id);
    const binding = await this.data.saveBinding({
      userId: user.id,
      projectId: project.id,
      repositoryId: repository.id,
      owner: repository.owner,
      name: repository.name,
      branch,
      rootPath,
      canPush: repository.canPush,
      resetBase: Boolean(
        existing &&
        (existing.repository_id !== repository.id ||
          existing.branch !== branch ||
          existing.root_path !== rootPath),
      ),
    });
    return { project, binding: publicGithubBinding(binding) };
  }

  async preview(
    request: Request,
    projectRef: string,
    direction: GithubSyncDirection,
  ) {
    const user = await this.auth.requireAuthor(request);
    return this.previewForUser(user, projectRef, direction);
  }

  async previewForUser(
    user: AuthUser,
    projectRef: string,
    direction: GithubSyncDirection,
  ) {
    const context = await this.context(user.id, projectRef);
    return direction === 'CLOUD_TO_GITHUB'
      ? this.previewPush(context)
      : this.previewPull(context);
  }

  async run(
    request: Request,
    projectRef: string,
    direction: GithubSyncDirection,
  ) {
    const user = await this.auth.requireAuthor(request);
    return this.runForUser(user, projectRef, direction);
  }

  async runForUser(
    user: AuthUser,
    projectRef: string,
    direction: GithubSyncDirection,
  ) {
    const baseContext = await this.bindingContext(user.id, projectRef);
    try {
      const context = {
        ...baseContext,
        token: await this.connections.getAccessToken(user.id),
      };
      return direction === 'CLOUD_TO_GITHUB'
        ? await this.push(context)
        : await this.pull(context);
    } catch (error) {
      if (error instanceof GithubApiError && error.status !== 409) {
        return this.pluginHandoffs.prepare(baseContext, direction, error.code);
      }
      if (error instanceof UnauthorizedException) {
        return this.pluginHandoffs.prepare(
          baseContext,
          direction,
          'GITHUB_CONNECTION_UNAVAILABLE',
        );
      }
      throw error;
    }
  }

  async pluginStatus(user: AuthUser, projectRef: string) {
    const { project, binding } = await this.getBindingForUser(
      user.id,
      projectRef,
    );
    if (!binding)
      throw new NotFoundException('GITHUB_PROJECT_BINDING_REQUIRED');
    return {
      project,
      binding,
      tokenSharedWithPlugin: false,
      githubMcpAuthorizationRequired: true,
    };
  }

  async preparePluginHandoff(
    user: AuthUser,
    projectRef: string,
    direction: GithubSyncDirection,
  ) {
    const context = await this.bindingContext(user.id, projectRef);
    try {
      return await this.pluginHandoffs.prepare(
        context,
        direction,
        'DIRECT_SYNC_NOT_REQUESTED',
      );
    } catch (error) {
      // Full repository snapshots exceed the bounded MCP handoff payload.
      // When the author has authorized GitHub directly, use the existing
      // Git tree/commit workflow instead of inflating the plugin payload.
      const oversized =
        error instanceof BadRequestException &&
        String(error.message).includes('GITHUB_PLUGIN_HANDOFF_TOO_LARGE');
      if (!oversized || direction !== 'CLOUD_TO_GITHUB') throw error;
      let token: string;
      try {
        token = await this.connections.getAccessToken(user.id);
      } catch {
        throw new BadRequestException(
          'GITHUB_LARGE_SYNC_REQUIRES_DIRECT_AUTH_OR_BATCHED_MCP',
        );
      }
      if (!context.binding.can_push) {
        throw new BadRequestException('GITHUB_REPOSITORY_READ_ONLY');
      }
      return this.push({ ...context, token });
    }
  }

  async completePluginHandoff(
    user: AuthUser,
    projectRef: string,
    input: {
      handoffId: string;
      commitSha: string;
      files?: Record<string, unknown>;
    },
  ) {
    // A completed push needs only binding/project metadata. Pull content is
    // hydrated by the handoff service after it has claimed and validated the
    // pending pull. This avoids enumerating all chapters for push receipts.
    const metadata = await this.projectBindingContext(user.id, projectRef);
    return this.pluginHandoffs.complete(
      user,
      { ...metadata, records: [] },
      input,
    );
  }

  private async projectBindingContext(userId: string, projectRef: string) {
    const project = await this.workspace.projectForUser(userId, projectRef);
    const binding = await this.data.getBinding(userId, project.id);
    if (!binding)
      throw new NotFoundException('GITHUB_PROJECT_BINDING_REQUIRED');
    return { userId, binding, project };
  }

  private async bindingContext(userId: string, projectRef: string) {
    const base = await this.projectBindingContext(userId, projectRef);
    const snapshot = await this.workspace.snapshotForUser(
      userId,
      base.project.id,
    );
    return { ...base, project: snapshot.project, records: snapshot.records };
  }

  private async context(userId: string, projectRef: string) {
    return {
      ...(await this.bindingContext(userId, projectRef)),
      token: await this.connections.getAccessToken(userId),
    };
  }

  private async remote(
    context: Awaited<ReturnType<GithubSyncService['context']>>,
  ) {
    const headSha = await this.github.getHead(
      context.token,
      context.binding.repository_owner,
      context.binding.repository_name,
      context.binding.branch,
    );
    const files = await this.github.readFiles(
      context.token,
      context.binding.repository_owner,
      context.binding.repository_name,
      headSha,
      context.binding.root_path,
    );
    return { headSha, files };
  }

  private async previewPush(
    context: Awaited<ReturnType<GithubSyncService['context']>>,
  ) {
    const remote = await this.remote(context);
    assertGithubSyncNotDiverged(context, remote.headSha);
    const desired = buildGithubFileSet(
      { project: context.project, records: context.records },
      context.binding.root_path,
      remote.headSha,
    );
    const previousManifest = remoteGithubManifest(
      remote.files,
      context.binding.root_path,
    );
    if (previousManifest) {
      assertGithubManifestProject(context.project.syncId, previousManifest);
    }
    assertNoUnownedGithubOverwrite(
      desired.files,
      remote.files,
      previousManifest,
    );
    const preview = buildGithubPushPreview(
      desired.files,
      remote.files,
      previousManifest,
    );
    return {
      direction: 'CLOUD_TO_GITHUB' as const,
      repository: context.binding.repository_full_name,
      branch: context.binding.branch,
      rootPath: context.binding.root_path,
      headSha: remote.headSha,
      knowledgeVersion: context.project.knowledgeVersion,
      ...preview,
    };
  }

  private async previewPull(
    context: Awaited<ReturnType<GithubSyncService['context']>>,
  ) {
    const remote = await this.remote(context);
    const manifest = requiredGithubManifest(
      remote.files,
      context.binding.root_path,
    );
    assertGithubManifestProject(context.project.syncId, manifest);
    const records = readGithubManifestRecords(
      remote.files,
      context.binding.root_path,
    );
    assertGithubSyncNotDiverged(context, remote.headSha);
    const preview = buildGithubPullPreview(
      records,
      context.records,
      context.binding,
    );
    return {
      direction: 'GITHUB_TO_CLOUD' as const,
      repository: context.binding.repository_full_name,
      branch: context.binding.branch,
      rootPath: context.binding.root_path,
      headSha: remote.headSha,
      knowledgeVersion: context.project.knowledgeVersion,
      ...preview,
    };
  }

  private async push(
    context: Awaited<ReturnType<GithubSyncService['context']>>,
  ) {
    if (!context.binding.can_push) {
      return this.pluginHandoffs.prepare(
        context,
        'CLOUD_TO_GITHUB',
        'GITHUB_REPOSITORY_READ_ONLY',
      );
    }
    const remote = await this.remote(context);
    assertGithubSyncNotDiverged(context, remote.headSha);
    const desired = buildGithubFileSet(
      { project: context.project, records: context.records },
      context.binding.root_path,
      remote.headSha,
    );
    const previousManifest = remoteGithubManifest(
      remote.files,
      context.binding.root_path,
    );
    if (previousManifest) {
      assertGithubManifestProject(context.project.syncId, previousManifest);
    }
    assertNoUnownedGithubOverwrite(
      desired.files,
      remote.files,
      previousManifest,
    );
    const preview = buildGithubPushPreview(
      desired.files,
      remote.files,
      previousManifest,
    );
    const changes = preview.actions.filter((item) => item.action !== 'NOOP');
    let commitSha = remote.headSha;
    if (changes.length) {
      await this.data.assertBindingCurrent({
        userId: context.userId,
        projectId: context.project.id,
        repositoryId: context.binding.repository_id,
        branch: context.binding.branch,
        rootPath: context.binding.root_path,
      });
      // GitHub creates one tree per commit. Bound each write to avoid large
      // requests; publish the manifest last so intermediate commits do not
      // advertise a completed sync.
      const batchSize = 100;
      const manifestPath = [...desired.files.keys()].find(
        (path) =>
          path.endsWith('novelos-manifest.json') ||
          path.endsWith('github-sync-manifest.json'),
      );
      const ordered = [
        ...changes.filter((item) => item.path !== manifestPath),
        ...changes.filter((item) => item.path === manifestPath),
      ];
      for (let offset = 0; offset < ordered.length; offset += batchSize) {
        const batch = ordered.slice(offset, offset + batchSize);
        const files = new Map(
          batch
            .filter((item) => item.action !== 'DELETE')
            .map((item) => [item.path, desired.files.get(item.path)!]),
        );
        commitSha = await this.github.createCommit({
          token: context.token,
          owner: context.binding.repository_owner,
          repo: context.binding.repository_name,
          branch: context.binding.branch,
          expectedHeadSha: commitSha,
          files,
          deletePaths: batch
            .filter((item) => item.action === 'DELETE')
            .map((item) => item.path),
          message: `NovelOS sync: ${context.project.name} (knowledge v${context.project.knowledgeVersion}) [${Math.floor(offset / batchSize) + 1}/${Math.ceil(ordered.length / batchSize)}]`,
        });
      }
    }
    await this.data.updateSyncBase({
      userId: context.userId,
      projectId: context.project.id,
      repositoryId: context.binding.repository_id,
      branch: context.binding.branch,
      rootPath: context.binding.root_path,
      commitSha,
      knowledgeVersion: context.project.knowledgeVersion,
      manifest: desired.manifest as unknown as Record<string, unknown>,
      mode: 'DIRECT',
    });
    return {
      status: changes.length ? 'SYNCED' : 'UP_TO_DATE',
      mode: 'DIRECT',
      commitSha,
      changedCount: changes.length,
      counts: preview.counts,
    };
  }

  private async pull(
    context: Awaited<ReturnType<GithubSyncService['context']>>,
  ) {
    const remote = await this.remote(context);
    return this.pluginHandoffs.applyPull(
      context,
      remote.files,
      remote.headSha,
      'DIRECT',
    );
  }
}
