import { StoryGraphSyncService } from '@server/root/modules/workspace-sync/story-graph-sync.service';

describe('StoryGraphSyncService', () => {
  const project = { id: 'project-1' };
  const auth = {
    requireAuthor: jest
      .fn()
      .mockResolvedValue({ id: 'editor-user', role: 'editor' }),
  };
  const projects = {
    resolveAccessible: jest.fn().mockResolvedValue(project),
  };
  const graph = {
    beginSnapshot: jest.fn(),
    upsertNodes: jest.fn(),
    upsertEdges: jest.fn(),
    activateSnapshot: jest.fn(),
    readActive: jest.fn(),
    readActiveMetadata: jest.fn(),
    rebuildFromCloud: jest.fn(),
    reconcileActiveFromCloud: jest.fn(),
  };

  beforeEach(() => jest.clearAllMocks());

  it('reconciles the ACTIVE graph through the authenticated project path', async () => {
    graph.reconcileActiveFromCloud.mockResolvedValue({
      reconciled: true,
      snapshotId: 'new-snapshot',
    });
    const service = new StoryGraphSyncService(
      auth as never,
      projects as never,
      graph as never,
    );
    await expect(
      service.reconcileActive({} as never, 'project-1'),
    ).resolves.toMatchObject({ reconciled: true });
    expect(graph.reconcileActiveFromCloud).toHaveBeenCalledWith(
      'project-1',
      'editor-user',
    );
  });

  it('stores visual links through node data without expecting edge rows', async () => {
    graph.beginSnapshot.mockResolvedValue({
      id: 'snapshot-1',
      status: 'UPLOADING',
    });
    graph.upsertNodes.mockResolvedValue(undefined);
    graph.upsertEdges.mockResolvedValue(undefined);
    const service = new StoryGraphSyncService(
      auth as never,
      projects as never,
      graph as never,
    );

    await service.begin({} as never, 'project-1', {
      schemaVersion: 'story-graph/v1',
      generatedAt: '2026-09-08T00:00:00.000Z',
      knowledgeVersion: 'kv_10',
      contentHash: 'a'.repeat(64),
      expectedNodeCount: 1,
      expectedEdgeCount: 1,
    });
    expect(graph.beginSnapshot).toHaveBeenCalledWith(
      expect.objectContaining({ expectedEdgeCount: 0 }),
    );
    await service.uploadNodes({} as never, 'project-1', 'snapshot-1', {
      nodes: [
        {
          id: 'P1-A',
          kind: 'outline',
          subtype: 'arc',
          label: 'Mở vực',
          status: 'CURRENT',
          provenance: {},
          data: { resolution: 'arc' },
        },
      ],
    });
    await service.uploadEdges({} as never, 'project-1', 'snapshot-1', {
      edges: [
        {
          id: 'P1-A-next-P1-B',
          kind: 'sequence_next',
          from: 'P1-A',
          to: 'P1-B',
          scope: 'outline',
          context: true,
          asOfChapter: 12,
        },
      ],
    });

    expect(graph.upsertNodes).toHaveBeenCalledWith('project-1', 'snapshot-1', [
      expect.objectContaining({ nodeId: 'P1-A', kind: 'outline' }),
    ]);
    expect(graph.upsertEdges).toHaveBeenCalledWith('project-1', 'snapshot-1', [
      expect.objectContaining({
        edgeId: 'P1-A-next-P1-B',
        fromNodeId: 'P1-A',
        scope: 'outline',
        data: { context: true, asOfChapter: 12 },
      }),
    ]);
  });

  it('reads only the active snapshot identity during a cloud-sync hash check', async () => {
    graph.readActiveMetadata.mockResolvedValue({
      snapshotId: 'snapshot-1',
      contentHash: 'existing-hash',
    });
    const service = new StoryGraphSyncService(
      auth as never,
      projects as never,
      graph as never,
    );

    await expect(
      service.readActiveMetadata({} as never, 'project-1'),
    ).resolves.toEqual({
      snapshotId: 'snapshot-1',
      contentHash: 'existing-hash',
    });
    expect(projects.resolveAccessible).toHaveBeenCalledWith(
      'editor-user',
      'project-1',
      expect.any(Boolean),
    );
    expect(graph.readActiveMetadata).toHaveBeenCalledWith('project-1');
    expect(graph.readActive).not.toHaveBeenCalled();
  });

  it('returns null metadata for an as-yet unsynced story graph', async () => {
    graph.readActiveMetadata.mockResolvedValue(null);
    const service = new StoryGraphSyncService(
      auth as never,
      projects as never,
      graph as never,
    );
    await expect(
      service.readActiveMetadata({} as never, 'project-1'),
    ).resolves.toBeNull();
    expect(graph.readActive).not.toHaveBeenCalled();
  });

  it('returns the active projection as the old StoryGraphView shape', async () => {
    graph.readActive.mockResolvedValue({
      snapshot: {
        id: 'snapshot-1',
        schema_version: 'story-graph/v1',
        generated_at: '2026-09-08T00:00:00.000Z',
        content_hash: 'hash',
        expected_node_count: 1,
        expected_edge_count: 0,
      },
      nodes: [
        {
          node_id: 'FS-001',
          kind: 'foreshadow',
          subtype: 'foreshadow',
          label: 'Mồi câu',
          status: 'OPEN',
          provenance_json: {},
          data_json: {},
        },
      ],
      edges: [],
    });
    const service = new StoryGraphSyncService(
      auth as never,
      projects as never,
      graph as never,
    );

    const result = await service.readActive({} as never, 'project-1');

    expect(result).toEqual(
      expect.objectContaining({
        schemaVersion: 'story-graph/v1',
        nodes: [expect.objectContaining({ id: 'FS-001', kind: 'foreshadow' })],
        edges: [],
      }),
    );
    expect(result).not.toHaveProperty('versionNumber');
    expect(result).not.toHaveProperty('versionKind');
  });

  it('activates a snapshot only against the active snapshot observed by the client', async () => {
    graph.activateSnapshot.mockResolvedValue({ snapshotId: 'snapshot-2' });
    graph.rebuildFromCloud.mockResolvedValue({
      snapshotId: 'snapshot-reconciled',
    });
    const service = new StoryGraphSyncService(
      auth as never,
      projects as never,
      graph as never,
    );

    const result = await service.finalize(
      {} as never,
      'project-1',
      'snapshot-2',
      {
        expectedActiveSnapshotId: 'snapshot-1',
      },
    );

    expect(graph.activateSnapshot).toHaveBeenCalledWith(
      'project-1',
      'snapshot-2',
      'editor-user',
      'snapshot-1',
    );
    expect(graph.rebuildFromCloud).toHaveBeenCalledWith(
      'project-1',
      'editor-user',
    );
    expect(result).toMatchObject({
      snapshotId: 'snapshot-reconciled',
      outlineGraphSync: { synced: true },
    });
  });

  it('requires an explicit null baseline when there is no active graph yet', async () => {
    const service = new StoryGraphSyncService(
      auth as never,
      projects as never,
      graph as never,
    );

    await expect(
      service.finalize({} as never, 'project-1', 'snapshot-2', {} as never),
    ).rejects.toThrow('EXPECTED_ACTIVE_STORY_GRAPH_SNAPSHOT_REQUIRED');
    await service.finalize({} as never, 'project-1', 'snapshot-2', {
      expectedActiveSnapshotId: null,
    });

    expect(graph.activateSnapshot).toHaveBeenCalledWith(
      'project-1',
      'snapshot-2',
      'editor-user',
      null,
    );
  });

  it('warns when reconciliation after upload fails without hiding the activated snapshot', async () => {
    graph.activateSnapshot.mockResolvedValue({ snapshotId: 'uploaded' });
    graph.rebuildFromCloud.mockRejectedValue(new Error('REBUILD_FAILED'));
    const service = new StoryGraphSyncService(
      auth as never,
      projects as never,
      graph as never,
    );
    await expect(
      service.finalize({} as never, 'project-1', 'uploaded', {
        expectedActiveSnapshotId: 'old',
      }),
    ).resolves.toMatchObject({
      snapshotId: 'uploaded',
      outlineGraphSync: {
        synced: false,
        code: 'OUTLINE_GRAPH_SYNC_PENDING',
        warning: 'REBUILD_FAILED',
      },
    });
  });
});
