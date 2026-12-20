import { ConflictException } from '@nestjs/common';
import { GithubSyncService } from '@server/root/modules/github-sync/github-sync.service';
import { buildGithubFileSet } from '@server/root/modules/github-sync/github-sync-files.util';

const head = 'a'.repeat(40);
const project = {
  id: 'project-id',
  syncId: 'fcd857e9-5097-4b89-802e-e23bac131e63',
  name: 'Story',
  knowledgeVersion: 5,
};
const records = [
  {
    syncId: '5f27eb67-8962-42ea-91cf-b424f556ed7e',
    recordType: 'DOCUMENT' as const,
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
];
const binding = {
  project_id: project.id,
  user_id: 'author-id',
  repository_id: 7,
  repository_owner: 'author',
  repository_name: 'story',
  repository_full_name: 'author/story',
  branch: 'main',
  root_path: 'novel',
  can_push: true,
  last_synced_commit_sha: null,
  last_synced_knowledge_version: null,
  last_manifest_json: {},
  last_sync_mode: null,
  last_synced_at: null,
  updated_at: new Date().toISOString(),
};

describe('GithubSyncService', () => {
  it('refuses to push over a repository root owned by another NovelOS project', async () => {
    const otherProject = {
      ...project,
      syncId: 'e7c71278-af15-46f5-be62-a5756e84bd0d',
    };
    const remote = buildGithubFileSet(
      { project: otherProject, records },
      binding.root_path,
      head,
    );
    const service = new GithubSyncService(
      {} as never,
      { getAccessToken: jest.fn().mockResolvedValue('token') } as never,
      { getBinding: jest.fn().mockResolvedValue(binding) } as never,
      {
        getHead: jest.fn().mockResolvedValue(head),
        readFiles: jest.fn().mockResolvedValue(remote.files),
      } as never,
      {} as never,
      {
        projectForUser: jest.fn().mockResolvedValue(project),
        snapshotForUser: jest.fn().mockResolvedValue({ project, records }),
      } as never,
    );

    await expect(
      service.previewForUser(
        { id: 'author-id', role: 'editor', status: 'active' } as never,
        project.id,
        'CLOUD_TO_GITHUB',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('GithubSyncService metadata without a full workspace snapshot', () => {
  function setup() {
    const workspace = {
      projectForUser: jest.fn().mockResolvedValue(project),
      snapshotForUser: jest
        .fn()
        .mockRejectedValue(new Error('full snapshot forbidden')),
    };
    const data = {
      getBinding: jest.fn().mockResolvedValue(binding),
      saveBinding: jest.fn().mockResolvedValue(binding),
    };
    const github = {
      getRepository: jest.fn().mockResolvedValue({
        id: binding.repository_id,
        owner: binding.repository_owner,
        name: binding.repository_name,
        canPush: true,
      }),
      getHead: jest.fn().mockResolvedValue(head),
    };
    const service = new GithubSyncService(
      {
        requireAuthor: jest.fn().mockResolvedValue({ id: 'author-id' }),
      } as never,
      { getAccessToken: jest.fn().mockResolvedValue('token') } as never,
      data as never,
      github as never,
      {} as never,
      workspace as never,
    );
    return { service, workspace, data, github };
  }

  it('reads GitHub binding without loading any story record', async () => {
    const { service, workspace, data } = setup();
    await expect(
      service.getBindingForUser('author-id', 'my-project'),
    ).resolves.toMatchObject({
      project: { id: project.id },
      binding: { projectId: project.id },
    });
    expect(workspace.projectForUser).toHaveBeenCalledWith(
      'author-id',
      'my-project',
    );
    expect(workspace.snapshotForUser).not.toHaveBeenCalled();
    expect(data.getBinding).toHaveBeenCalledWith('author-id', project.id);
  });

  it('returns the same lightweight GPT GitHub status without snapshot', async () => {
    const { service, workspace } = setup();
    await expect(
      service.pluginStatus(
        { id: 'author-id', role: 'editor', status: 'active' } as never,
        'my-project',
      ),
    ).resolves.toMatchObject({
      project: { id: project.id },
      tokenSharedWithPlugin: false,
      githubMcpAuthorizationRequired: true,
    });
    expect(workspace.projectForUser).toHaveBeenCalledTimes(1);
    expect(workspace.snapshotForUser).not.toHaveBeenCalled();
  });

  it('rejects unbound GitHub status with the existing typed not-found error', async () => {
    const { service, workspace, data } = setup();
    data.getBinding.mockResolvedValueOnce(null);
    await expect(
      service.pluginStatus(
        { id: 'author-id', role: 'editor', status: 'active' } as never,
        'my-project',
      ),
    ).rejects.toThrow('GITHUB_PROJECT_BINDING_REQUIRED');
    expect(workspace.snapshotForUser).not.toHaveBeenCalled();
  });

  it('binds a GitHub repository without loading a full workspace', async () => {
    const { service, workspace, data, github } = setup();
    await expect(
      service.bind({} as never, 'my-project', {
        repositoryId: binding.repository_id,
        branch: binding.branch,
        rootPath: binding.root_path,
      } as never),
    ).resolves.toMatchObject({ project: { id: project.id } });
    expect(workspace.projectForUser).toHaveBeenCalledWith(
      'author-id',
      'my-project',
    );
    expect(workspace.snapshotForUser).not.toHaveBeenCalled();
    expect(github.getHead).toHaveBeenCalledTimes(1);
    expect(data.saveBinding).toHaveBeenCalledWith(
      expect.objectContaining({ projectId: project.id }),
    );
  });

  it('does not fetch a GitHub token when metadata access is denied', async () => {
    const { service, workspace, data } = setup();
    workspace.projectForUser.mockRejectedValueOnce(new Error('not authorized'));
    await expect(
      service.getBindingForUser('author-id', 'other'),
    ).rejects.toThrow('not authorized');
    expect(data.getBinding).not.toHaveBeenCalled();
    expect(workspace.snapshotForUser).not.toHaveBeenCalled();
  });
});

describe('Plugin push receipt performance', () => {
  it('checks project binding without reading manuscript bodies', async () => {
    const workspace = {
      projectForUser: jest.fn().mockResolvedValue(project),
      snapshotForUser: jest
        .fn()
        .mockRejectedValue(new Error('unnecessary full snapshot')),
    };
    const complete = jest.fn().mockResolvedValue({ status: 'SYNCED' });
    const service = new GithubSyncService(
      {} as never,
      {} as never,
      { getBinding: jest.fn().mockResolvedValue(binding) } as never,
      {} as never,
      { complete } as never,
      workspace as never,
    );
    await service.completePluginHandoff(
      { id: 'author-id' } as never,
      project.id,
      { handoffId: '4a032d53-89a4-4368-bd6d-612be2340290', commitSha: head },
    );
    expect(workspace.projectForUser).toHaveBeenCalledTimes(1);
    expect(workspace.snapshotForUser).not.toHaveBeenCalled();
    expect(complete).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ records: [] }),
      expect.anything(),
    );
  });
});
