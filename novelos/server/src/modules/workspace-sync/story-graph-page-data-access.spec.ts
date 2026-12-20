import { StoryGraphProjectionDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/story-graph-projection.data-access';

describe('PERF-01 graph data access does not enumerate a full snapshot', () => {
  it('queries only 31 live root outlines for a page of 30, with a stable next cursor', async () => {
    const rows = Array.from({ length: 31 }, (_, i) => ({
      node_id: `outline-${String(i + 1).padStart(3, '0')}`,
      kind: 'outline',
      subtype: 'L1',
      label: `QA outline ${i}`,
      status: 'ACTIVE',
      provenance_json: {},
      data_json: { parentId: null, resolutionLevel: 1 },
    }));
    type BuilderMethod =
      | jest.Mock
      | ((
          resolve: (value: unknown) => unknown,
          reject: (reason: unknown) => unknown,
        ) => Promise<unknown>);
    const snapshotBuilder: Record<string, BuilderMethod> = {};
    for (const method of ['select', 'eq', 'order', 'limit']) {
      snapshotBuilder[method] = jest
        .fn()
        .mockImplementation(() => snapshotBuilder);
    }
    snapshotBuilder.maybeSingle = jest.fn().mockResolvedValue({
      data: {
        id: 'd2cee228-21b7-5dc7-92bc-a5b57927dc12',
        content_hash: 'qa-hash',
      },
      error: null,
    });
    const graphBuilder: Record<string, BuilderMethod> = {};
    for (const method of ['select', 'eq', 'order', 'limit', 'gt', 'is', 'or']) {
      graphBuilder[method] = jest.fn().mockImplementation(() => graphBuilder);
    }
    graphBuilder.then = (
      resolve: (value: unknown) => unknown,
      reject: (reason: unknown) => unknown,
    ) => Promise.resolve({ data: rows, error: null }).then(resolve, reject);
    const client = {
      from: jest.fn().mockReturnValue(snapshotBuilder),
      rpc: jest.fn().mockReturnValue(graphBuilder),
    };
    const service = new StoryGraphProjectionDataAccess({
      createServiceRoleClient: jest.fn().mockReturnValue(client),
    } as never);

    const page = await service.readActivePage(
      'qa-project',
      'outline',
      30,
      null,
      null,
    );
    expect(client.from).toHaveBeenCalledWith('story_graph_snapshots');
    expect(client.rpc).toHaveBeenCalledWith(
      'novelos_current_story_graph_nodes',
      {
        p_project_id: 'qa-project',
        p_snapshot_id: 'd2cee228-21b7-5dc7-92bc-a5b57927dc12',
      },
    );
    expect(graphBuilder.eq).toHaveBeenCalledWith('kind', 'outline');
    expect(graphBuilder.is).toHaveBeenCalledWith('data_json->>parentId', null);
    expect(graphBuilder.or).toHaveBeenCalledWith(
      'data_json->>resolutionLevel.eq.1,data_json->>resolutionLevel.eq.L1,data_json->>resolutionName.eq.macro_story_direction,and(data_json->>resolutionLevel.is.null,data_json->>resolutionName.is.null)',
    );
    expect(graphBuilder.limit).toHaveBeenCalledWith(31);
    expect(page.nodes).toHaveLength(30);
    expect(page.nextCursor).toBe('outline-030');
  });

  it('refuses to combine pages from different snapshot generations', async () => {
    const service = new StoryGraphProjectionDataAccess({} as never);
    jest.spyOn(service, 'readActiveMetadata').mockResolvedValue({
      snapshotId: '8245f313-3792-5f62-b2dd-6cd1e3b595ec',
      contentHash: 'first',
    });
    await expect(
      service.readActivePage(
        'qa-project',
        'chapter',
        30,
        'chapter-030',
        '4b79455a-4b53-544c-aec3-2455fea0bfe0',
      ),
    ).rejects.toThrow('STORY_GRAPH_SNAPSHOT_CHANGED');
  });
});
