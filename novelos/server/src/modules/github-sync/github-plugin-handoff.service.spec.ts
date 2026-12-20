import { ConflictException, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '@server/root/modules/auth/types/AuthUser.type';
import { GithubPluginHandoffService } from '@server/root/modules/github-sync/github-plugin-handoff.service';
import type { GithubSyncContext } from '@server/root/modules/github-sync/github-sync-context';
import { buildGithubFileSet } from '@server/root/modules/github-sync/github-sync-files.util';

const oldHead = 'a'.repeat(40);
const newHead = 'b'.repeat(40);
const user: AuthUser = {
  id: 'author-id',
  email: 'author@example.com',
  displayName: 'Author',
  role: 'editor',
  status: 'active',
  avatarUrl: null,
};
const context: GithubSyncContext = {
  userId: 'author-id',
  binding: {
    project_id: 'project-id',
    user_id: 'author-id',
    repository_id: 7,
    repository_owner: 'author',
    repository_name: 'story',
    repository_full_name: 'author/story',
    branch: 'main',
    root_path: 'novel',
    can_push: false,
    last_synced_commit_sha: oldHead,
    last_synced_knowledge_version: 5,
    last_manifest_json: {},
    last_sync_mode: 'DIRECT',
    last_synced_at: null,
    updated_at: new Date().toISOString(),
  },
  project: {
    id: 'project-id',
    syncId: 'fcd857e9-5097-4b89-802e-e23bac131e63',
    name: 'Story',
    knowledgeVersion: 5,
  },
  records: [
    {
      syncId: '5f27eb67-8962-42ea-91cf-b424f556ed7e',
      recordType: 'DOCUMENT',
      subtype: 'CANON',
      title: 'World',
      sourceRef: 'canon/world.md',
      status: 'APPROVED',
      contentMd: '# World\n',
      contentJson: { sourcePath: 'canon/world.md' },
      contentHash: 'c'.repeat(64),
      cloudId: 'cloud-id',
      revision: 1,
      deleted: false,
    },
  ],
};

function createService() {
  const connections = {
    getAccessToken: jest.fn().mockRejectedValue(new Error('token unavailable')),
  };
  const data = {
    createHandoff: jest.fn().mockResolvedValue({
      id: '4a032d53-89a4-4368-bd6d-612be2340290',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    }),
    claimHandoff: jest.fn(),
    assertBindingCurrent: jest.fn().mockResolvedValue(undefined),
    updateSyncBase: jest.fn().mockResolvedValue(undefined),
  };
  const github = {
    getHead: jest.fn().mockRejectedValue(new Error('network unavailable')),
    readFiles: jest.fn(),
  };
  const workspace = {
    snapshotForUser: jest.fn().mockResolvedValue({
      project: context.project,
      records: context.records,
    }),
    upsertResolved: jest.fn(),
    markDeletedResolved: jest.fn(),
    commitResolved: jest.fn(),
  };
  const service = new GithubPluginHandoffService(
    connections as never,
    data as never,
    github as never,
    workspace as never,
  );
  return { connections, data, github, service, workspace };
}

describe('GithubPluginHandoffService', () => {
  it('prepares a bounded fallback even when direct GitHub reads fail', async () => {
    const { connections, data, service } = createService();
    connections.getAccessToken.mockResolvedValue('encrypted-server-token');

    await expect(
      service.prepare(context, 'CLOUD_TO_GITHUB', 'GITHUB_HTTP_503'),
    ).resolves.toEqual(
      expect.objectContaining({
        status: 'PLUGIN_REQUIRED',
        mode: 'PLUGIN',
        reason: 'GITHUB_HTTP_503',
      }),
    );
    expect(data.createHandoff).toHaveBeenCalledTimes(1);
    expect(data.createHandoff).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedHeadSha: null,
      }),
    );
    const serializedCall = JSON.stringify(data.createHandoff.mock.calls);
    expect(serializedCall).toContain('"headVerified":false');
    expect(serializedCall).toContain(`"syncBaseSha":"${oldHead}"`);
    expect(serializedCall).not.toContain('encrypted-server-token');
  });

  it('finalizes a plugin push from returned files without a NovelOS GitHub token', async () => {
    const { connections, data, service } = createService();
    const desired = buildGithubFileSet(
      { project: context.project, records: context.records },
      context.binding.root_path,
      oldHead,
    );
    data.claimHandoff.mockResolvedValue({
      id: '4a032d53-89a4-4368-bd6d-612be2340290',
      user_id: user.id,
      project_id: context.project.id,
      direction: 'CLOUD_TO_GITHUB',
      expected_head_sha: oldHead,
      expected_knowledge_version: context.project.knowledgeVersion,
      payload_json: {
        repositoryId: context.binding.repository_id,
        repository: context.binding.repository_full_name,
        branch: context.binding.branch,
        rootPath: context.binding.root_path,
        files: Object.fromEntries(desired.files),
      },
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      consumed_at: new Date().toISOString(),
    });

    await expect(
      service.complete(user, context, {
        handoffId: '4a032d53-89a4-4368-bd6d-612be2340290',
        commitSha: newHead,
        files: Object.fromEntries(desired.files),
      }),
    ).resolves.toEqual({
      status: 'SYNCED',
      mode: 'PLUGIN',
      commitSha: newHead,
    });

    expect(data.claimHandoff).toHaveBeenCalledWith(
      user.id,
      context.project.id,
      '4a032d53-89a4-4368-bd6d-612be2340290',
    );
    expect(connections.getAccessToken).not.toHaveBeenCalled();
    expect(data.updateSyncBase).toHaveBeenCalledWith(
      expect.objectContaining({
        branch: context.binding.branch,
        commitSha: newHead,
        mode: 'PLUGIN',
        projectId: context.project.id,
        repositoryId: context.binding.repository_id,
        rootPath: context.binding.root_path,
        userId: user.id,
      }),
    );
  });

  it('rejects an already claimed or expired handoff', async () => {
    const { data, service } = createService();
    data.claimHandoff.mockResolvedValue(null);

    await expect(
      service.complete(user, context, {
        handoffId: '4a032d53-89a4-4368-bd6d-612be2340290',
        commitSha: newHead,
        files: {},
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejects a handoff created before the project was rebound', async () => {
    const { data, service, workspace } = createService();
    data.claimHandoff.mockResolvedValue({
      id: '4a032d53-89a4-4368-bd6d-612be2340290',
      user_id: user.id,
      project_id: context.project.id,
      direction: 'GITHUB_TO_CLOUD',
      expected_head_sha: null,
      expected_knowledge_version: context.project.knowledgeVersion,
      payload_json: {
        repositoryId: 999,
        repository: 'other/repository',
        branch: 'main',
        rootPath: 'novel',
        syncBaseSha: oldHead,
      },
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      consumed_at: new Date().toISOString(),
    });

    await expect(
      service.complete(user, context, {
        handoffId: '4a032d53-89a4-4368-bd6d-612be2340290',
        commitSha: newHead,
        files: {},
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(workspace.upsertResolved).not.toHaveBeenCalled();
    expect(data.updateSyncBase).not.toHaveBeenCalled();
  });

  it('accepts the GitHub MCP head for a pull when direct HEAD verification was unavailable', async () => {
    const { data, service, workspace } = createService();
    const remote = buildGithubFileSet(
      { project: context.project, records: context.records },
      context.binding.root_path,
      oldHead,
    );
    data.claimHandoff.mockResolvedValue({
      id: '4a032d53-89a4-4368-bd6d-612be2340290',
      user_id: user.id,
      project_id: context.project.id,
      direction: 'GITHUB_TO_CLOUD',
      expected_head_sha: null,
      expected_knowledge_version: context.project.knowledgeVersion,
      payload_json: {
        repositoryId: context.binding.repository_id,
        repository: context.binding.repository_full_name,
        branch: context.binding.branch,
        rootPath: context.binding.root_path,
        syncBaseSha: oldHead,
        headVerified: false,
      },
      expires_at: new Date(Date.now() + 60_000).toISOString(),
      consumed_at: new Date().toISOString(),
    });
    workspace.upsertResolved.mockResolvedValue({ revision: 2 });
    workspace.commitResolved.mockResolvedValue({
      knowledgeVersion: context.project.knowledgeVersion + 1,
    });

    await expect(
      service.complete(user, context, {
        handoffId: '4a032d53-89a4-4368-bd6d-612be2340290',
        commitSha: newHead,
        files: Object.fromEntries(remote.files),
      }),
    ).resolves.toEqual(
      expect.objectContaining({
        status: 'SYNCED',
        mode: 'PLUGIN',
        commitSha: newHead,
      }),
    );
    expect(data.assertBindingCurrent).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: context.project.id,
        repositoryId: context.binding.repository_id,
        userId: context.userId,
      }),
    );
  });
});
