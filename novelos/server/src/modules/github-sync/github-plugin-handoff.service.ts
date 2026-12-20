import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';
import { previousGithubManifestIds } from '@server/root/modules/github-sync/github-binding.util';
import type { GithubSyncDirection } from '@server/root/modules/github-sync/dto/run-github-sync.dto';
import { GithubApiClientService } from '@server/root/modules/github-sync/github-api-client.service';
import { GithubConnectionService } from '@server/root/modules/github-sync/github-connection.service';
import type { GithubSyncContext } from '@server/root/modules/github-sync/github-sync-context';
import {
  assertNoUnownedGithubOverwrite,
  buildGithubFileSet,
  buildGithubPushPreview,
  readGithubManifestRecords,
} from '@server/root/modules/github-sync/github-sync-files.util';
import {
  MAX_HANDOFF_JSON_BYTES,
  assertHandoffBinding,
  handoffPayloadFiles,
  handoffSyncBaseSha,
  pluginFiles,
  storedGithubManifest,
} from '@server/root/modules/github-sync/github-plugin-handoff.util';
import {
  assertGithubManifestProject,
  remoteGithubManifest,
  requiredGithubManifest,
} from '@server/root/modules/github-sync/github-sync-manifest.util';
import {
  GithubSyncDataAccess,
  type GithubHandoffRow,
} from '@server/root/modules/github-sync/github-sync.data-access';
import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';

const HANDOFF_TTL_MS = 15 * 60 * 1000;

@Injectable()
export class GithubPluginHandoffService {
  constructor(
    private readonly connections: GithubConnectionService,
    private readonly data: GithubSyncDataAccess,
    private readonly github: GithubApiClientService,
    private readonly workspace: WorkspaceSyncService,
  ) {}

  async prepare(
    context: GithubSyncContext,
    direction: GithubSyncDirection,
    reason: string,
  ) {
    let token = context.token;
    if (!token) {
      try {
        token = await this.connections.getAccessToken(context.userId);
      } catch {
        token = undefined;
      }
    }
    let remote: { headSha: string | null; files: Map<string, string> } = {
      headSha: null,
      files: new Map<string, string>(),
    };
    let headVerified = false;
    if (token) {
      try {
        remote = await this.readRemote({ ...context, token });
        headVerified = true;
      } catch {
        // The handoff exists specifically for cases where direct GitHub access
        // cannot be trusted to complete. Keep the last verified sync base.
      }
    }
    const expectedHeadSha = headVerified ? remote.headSha : null;
    const manifestBaseSha = headVerified
      ? remote.headSha
      : context.binding.last_synced_commit_sha;
    const payload: Record<string, unknown> = {
      version: 1,
      repositoryId: context.binding.repository_id,
      repository: context.binding.repository_full_name,
      branch: context.binding.branch,
      rootPath: context.binding.root_path,
      direction,
      expectedHeadSha,
      headVerified,
      syncBaseSha: context.binding.last_synced_commit_sha,
      expectedKnowledgeVersion: context.project.knowledgeVersion,
      tokenIncluded: false,
    };
    if (direction === 'CLOUD_TO_GITHUB') {
      const desired = buildGithubFileSet(
        { project: context.project, records: context.records },
        context.binding.root_path,
        manifestBaseSha,
      );
      const previousManifest =
        remoteGithubManifest(remote.files, context.binding.root_path) ??
        storedGithubManifest(context.binding);
      if (previousManifest) {
        assertGithubManifestProject(context.project.syncId, previousManifest);
      }
      if (headVerified) {
        assertNoUnownedGithubOverwrite(
          desired.files,
          remote.files,
          previousManifest,
        );
      }
      const preview = buildGithubPushPreview(
        desired.files,
        remote.files,
        previousManifest,
      );
      payload.files = Object.fromEntries(desired.files);
      payload.actions = preview.actions.filter(
        (item) => item.action !== 'NOOP',
      );
    }
    if (
      Buffer.byteLength(JSON.stringify(payload), 'utf8') >
      MAX_HANDOFF_JSON_BYTES
    ) {
      throw new BadRequestException('GITHUB_PLUGIN_HANDOFF_TOO_LARGE');
    }
    const handoff = await this.data.createHandoff({
      userId: context.userId,
      projectId: context.project.id,
      direction,
      expectedHeadSha,
      expectedKnowledgeVersion: context.project.knowledgeVersion,
      payload,
      expiresAt: new Date(Date.now() + HANDOFF_TTL_MS).toISOString(),
    });
    return {
      status: 'PLUGIN_REQUIRED',
      mode: 'PLUGIN',
      reason,
      handoff: { ...handoff, ...payload },
      instructions:
        'Authorize the official GitHub MCP separately. NovelOS never sends its GitHub token to the plugin.',
    };
  }

  async complete(
    user: AuthUser,
    context: GithubSyncContext,
    input: {
      handoffId: string;
      commitSha: string;
      files?: Record<string, unknown>;
    },
  ) {
    if (!/^[0-9a-f]{40}$/u.test(input.commitSha)) {
      throw new BadRequestException('GITHUB_COMMIT_SHA_INVALID');
    }
    const handoff = await this.data.claimHandoff(
      user.id,
      context.project.id,
      input.handoffId,
    );
    if (!handoff) throw new NotFoundException('GITHUB_SYNC_HANDOFF_NOT_FOUND');
    assertHandoffBinding(handoff.payload_json, context.binding);
    if (
      handoff.expected_knowledge_version !== context.project.knowledgeVersion
    ) {
      throw new ConflictException('GITHUB_SYNC_CLOUD_CHANGED');
    }
    if (
      handoff.expected_head_sha &&
      handoff.expected_head_sha !== input.commitSha &&
      handoff.direction === 'GITHUB_TO_CLOUD'
    ) {
      throw new ConflictException('GITHUB_HEAD_CHANGED');
    }

    let result: Record<string, unknown>;
    if (handoff.direction === 'CLOUD_TO_GITHUB') {
      result = await this.completePush(
        user.id,
        context,
        handoff,
        input.commitSha,
        input.files,
      );
    } else {
      const snapshot = await this.workspace.snapshotForUser(
        user.id,
        context.project.id,
      );
      result = await this.applyPull(
        { ...context, project: snapshot.project, records: snapshot.records },
        pluginFiles(input.files),
        input.commitSha,
        'PLUGIN',
      );
    }
    return result;
  }

  async applyPull(
    context: GithubSyncContext,
    files: Map<string, string>,
    commitSha: string,
    mode: 'DIRECT' | 'PLUGIN',
  ) {
    const manifest = requiredGithubManifest(files, context.binding.root_path);
    assertGithubManifestProject(context.project.syncId, manifest);
    const incoming = readGithubManifestRecords(
      files,
      context.binding.root_path,
    );
    const current = new Map(
      context.records
        .filter((row) => !row.deleted)
        .map((row) => [row.syncId, row]),
    );
    const bothChanged =
      context.binding.last_synced_commit_sha !== null &&
      context.binding.last_synced_knowledge_version !== null &&
      context.binding.last_synced_commit_sha !== commitSha &&
      context.binding.last_synced_knowledge_version !==
        context.project.knowledgeVersion;
    if (bothChanged) throw new ConflictException('GITHUB_SYNC_DIVERGED');
    await this.data.assertBindingCurrent({
      userId: context.userId,
      projectId: context.project.id,
      repositoryId: context.binding.repository_id,
      branch: context.binding.branch,
      rootPath: context.binding.root_path,
    });

    let changedCount = 0;
    for (const record of incoming) {
      const existing = current.get(record.syncId);
      if (existing?.contentHash === record.contentHash) continue;
      await this.workspace.upsertResolved(context.userId, context.project.id, {
        syncId: record.syncId,
        recordType: record.recordType,
        subtype: record.subtype,
        title: record.title,
        sourceRef: record.sourceRef,
        status: record.status,
        contentMd: record.contentMd,
        contentJson: record.contentJson,
        expectedRevision: existing?.revision,
      });
      changedCount += 1;
    }
    const incomingIds = new Set(incoming.map((row) => row.syncId));
    const previousIds = previousGithubManifestIds(context.binding);
    for (const [syncId, existing] of current) {
      if (!previousIds.has(syncId) || incomingIds.has(syncId)) continue;
      await this.workspace.markDeletedResolved(
        context.userId,
        context.project.id,
        {
          syncId,
          recordType: existing.recordType,
          expectedRevision: existing.revision,
        },
      );
      changedCount += 1;
    }
    const commit = await this.workspace.commitResolved(
      context.project.id,
      changedCount,
    );
    await this.data.updateSyncBase({
      userId: context.userId,
      projectId: context.project.id,
      repositoryId: context.binding.repository_id,
      branch: context.binding.branch,
      rootPath: context.binding.root_path,
      commitSha,
      knowledgeVersion: commit.knowledgeVersion,
      manifest: manifest as unknown as Record<string, unknown>,
      mode,
    });
    return {
      status: changedCount ? 'SYNCED' : 'UP_TO_DATE',
      mode,
      commitSha,
      knowledgeVersion: commit.knowledgeVersion,
      changedCount,
    };
  }

  private async completePush(
    userId: string,
    context: GithubSyncContext,
    handoff: GithubHandoffRow,
    commitSha: string,
    returnedFiles: Record<string, unknown> | undefined,
  ) {
    let files: Map<string, string>;
    if (returnedFiles) {
      files = pluginFiles(returnedFiles);
    } else {
      const token = await this.connections.getAccessToken(userId);
      const remote = await this.readRemote({ ...context, token });
      if (remote.headSha !== commitSha) {
        throw new ConflictException('GITHUB_PLUGIN_COMMIT_NOT_AT_HEAD');
      }
      files = remote.files;
    }
    const expectedFiles = handoffPayloadFiles(handoff.payload_json);
    for (const [path, content] of expectedFiles) {
      if (files.get(path) !== content) {
        throw new ConflictException('GITHUB_PLUGIN_CONTENT_MISMATCH');
      }
    }
    const manifest = requiredGithubManifest(files, context.binding.root_path);
    assertGithubManifestProject(context.project.syncId, manifest);
    if (manifest.knowledgeVersion !== context.project.knowledgeVersion) {
      throw new ConflictException('GITHUB_PLUGIN_MANIFEST_STALE');
    }
    const expectedManifestBase =
      handoff.expected_head_sha ?? handoffSyncBaseSha(handoff.payload_json);
    if (manifest.baseCommitSha !== expectedManifestBase) {
      throw new ConflictException('GITHUB_PLUGIN_SYNC_BASE_MISMATCH');
    }
    readGithubManifestRecords(files, context.binding.root_path);
    await this.data.updateSyncBase({
      userId,
      projectId: context.project.id,
      repositoryId: context.binding.repository_id,
      branch: context.binding.branch,
      rootPath: context.binding.root_path,
      commitSha,
      knowledgeVersion: context.project.knowledgeVersion,
      manifest: manifest as unknown as Record<string, unknown>,
      mode: 'PLUGIN',
    });
    return { status: 'SYNCED', mode: 'PLUGIN', commitSha };
  }

  private async readRemote(context: GithubSyncContext & { token: string }) {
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
}
