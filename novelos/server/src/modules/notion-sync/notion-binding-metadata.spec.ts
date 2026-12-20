import { NotionSyncService } from '@server/root/modules/notion-sync/notion-sync.service';

describe('NotionSyncService metadata-only binding operations', () => {
  const project = {
    id: 'project-id',
    syncId: 'project-sync-id',
    name: 'My Story',
    knowledgeVersion: 17,
  };
  const binding = {
    project_id: project.id,
    page_id: 'notion-page-id',
    page_title: 'My Story',
    page_url: 'https://notion.so/notion-page-id',
    last_synced_knowledge_version: 17,
    last_synced_at: null,
  };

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
    const notion = {
      getPage: jest.fn().mockResolvedValue({
        object: 'page',
        id: binding.page_id,
        url: binding.page_url,
        title: binding.page_title,
      }),
    };
    const connections = {
      getAccessToken: jest.fn().mockResolvedValue('token'),
    };
    const service = new NotionSyncService(
      {
        requireAuthor: jest.fn().mockResolvedValue({ id: 'author-id' }),
      } as never,
      connections as never,
      data as never,
      notion as never,
      workspace as never,
    );
    return { service, workspace, data, notion, connections };
  }

  it('reads project binding without full workspace content', async () => {
    const { service, workspace, data } = setup();
    await expect(
      service.getBinding({} as never, 'project-ref'),
    ).resolves.toMatchObject({
      project: { id: project.id },
      binding: { projectId: project.id },
    });
    expect(workspace.projectForUser).toHaveBeenCalledWith(
      'author-id',
      'project-ref',
    );
    expect(workspace.snapshotForUser).not.toHaveBeenCalled();
    expect(data.getBinding).toHaveBeenCalledWith('author-id', project.id);
  });

  it('binds a Notion page using only authorized project metadata', async () => {
    const { service, workspace, data } = setup();
    await expect(
      service.bind({} as never, 'project-ref', {
        pageId: binding.page_id,
        pageTitle: binding.page_title,
      }),
    ).resolves.toMatchObject({ project: { id: project.id } });
    expect(workspace.projectForUser).toHaveBeenCalledWith(
      'author-id',
      'project-ref',
    );
    expect(workspace.snapshotForUser).not.toHaveBeenCalled();
    expect(data.saveBinding).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'author-id',
        projectId: project.id,
        pageId: binding.page_id,
      }),
    );
  });

  it('rejects a cross-owner project before contacting Notion', async () => {
    const { service, workspace, notion, connections, data } = setup();
    workspace.projectForUser.mockRejectedValueOnce(
      new Error('CLOUD_WORKSPACE_NOT_FOUND'),
    );
    await expect(
      service.bind({} as never, 'other-project', {
        pageId: binding.page_id,
        pageTitle: 'Other',
      }),
    ).rejects.toThrow('CLOUD_WORKSPACE_NOT_FOUND');
    expect(connections.getAccessToken).not.toHaveBeenCalled();
    expect(notion.getPage).not.toHaveBeenCalled();
    expect(data.saveBinding).not.toHaveBeenCalled();
  });
});

describe('Notion sync snapshot lifecycle', () => {
  it('does not load content when the sync lock is already held', async () => {
    const project = { id: 'project-id', syncId: 'project-sync-id' };
    const workspace = {
      projectForUser: jest.fn().mockResolvedValue(project),
      snapshotForUser: jest.fn(),
    };
    const data = {
      getBinding: jest.fn().mockResolvedValue({ page_id: 'page-id' }),
      acquireSyncLock: jest.fn().mockResolvedValue(false),
    };
    const service = new NotionSyncService(
      {
        requireAuthor: jest.fn().mockResolvedValue({ id: 'author-id' }),
      } as never,
      {} as never,
      data as never,
      {} as never,
      workspace as never,
    );
    await expect(
      service.run({} as never, project.id, 'CLOUD_TO_NOTION'),
    ).rejects.toThrow('NOTION_SYNC_ALREADY_RUNNING');
    expect(workspace.snapshotForUser).not.toHaveBeenCalled();
  });
});

describe('Notion content enumeration', () => {
  it('reuses one snapshot for a no-change push or pull', async () => {
    const project = {
      id: 'p',
      syncId: 'p-sync',
      name: 'Story',
      knowledgeVersion: 7,
    };
    for (const direction of ['CLOUD_TO_NOTION', 'NOTION_TO_CLOUD'] as const) {
      const workspace = {
        projectForUser: jest.fn().mockResolvedValue(project),
        snapshotForUser: jest.fn().mockResolvedValue({ project, records: [] }),
      };
      const data = {
        getBinding: jest.fn().mockResolvedValue({
          page_id: 'root',
          last_manifest_json: { records: [] },
        }),
        acquireSyncLock: jest.fn().mockResolvedValue(true),
        releaseSyncLock: jest.fn(),
        assertBindingCurrent: jest.fn(),
        updateSyncBase: jest.fn(),
      };
      const notion = {
        getPage: jest.fn().mockResolvedValue({ object: 'page', id: 'root' }),
        getBlockChildren: jest.fn().mockResolvedValue([]),
        searchPages: jest.fn().mockResolvedValue([]),
      };
      const service = new NotionSyncService(
        {
          requireAuthor: jest.fn().mockResolvedValue({ id: 'author' }),
        } as never,
        { getAccessToken: jest.fn().mockResolvedValue('token') } as never,
        data as never,
        notion as never,
        workspace as never,
      );
      await service.run({} as never, project.id, direction);
      expect(workspace.snapshotForUser).toHaveBeenCalledTimes(1);
      expect(data.releaseSyncLock).toHaveBeenCalledTimes(1);
    }
  });
});
