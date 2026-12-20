import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';

describe('WorkspaceSyncService document editing', () => {
  it('rebuilds the graph after a new approved outline and skips a pending proposal', async () => {
    const records = {
      syncDocument: jest.fn().mockResolvedValue({
        id: 'outline-id',
        revision: 1,
        versionId: 'version-1',
        versionNumber: 1,
      }),
    };
    const graph = {
      rebuildFromCloud: jest.fn().mockResolvedValue({ snapshotId: 'graph-1' }),
    };
    const service = new WorkspaceSyncService(
      {} as never,
      {} as never,
      records as never,
      {} as never,
      {} as never,
      graph as never,
    );
    const input = {
      syncId: 'd0ad992f-0699-5ca5-8576-82b777d32583',
      recordType: 'DOCUMENT' as const,
      subtype: 'ARC_OUTLINE',
      title: 'Outline',
      sourceRef: 'outlines/outline.md',
      contentMd: '# Outline',
      contentJson: {
        outlineUnits: [
          { stableId: 'arc-1', type: 'ARC', title: 'Arc', order: 1 },
        ],
      },
    };
    await expect(
      service.upsertResolved('author-id', 'project-id', {
        ...input,
        status: 'APPROVED',
      }),
    ).resolves.toMatchObject({ outlineGraphSync: { synced: true } });
    expect(graph.rebuildFromCloud).toHaveBeenCalledTimes(1);
    await service.upsertResolved('author-id', 'project-id', {
      ...input,
      status: 'PENDING_REVIEW',
    });
    expect(graph.rebuildFromCloud).toHaveBeenCalledTimes(1);
  });

  it('rebuilds after an approved outline edit and reports a graph failure without losing the saved edit', async () => {
    const records = {
      syncDocument: jest.fn().mockResolvedValue({
        id: 'outline-id',
        revision: 2,
        versionId: 'version-2',
        versionNumber: 2,
      }),
    };
    const graph = {
      rebuildFromCloud: jest.fn().mockRejectedValue(new Error('GRAPH_FAILURE')),
    };
    const service = new WorkspaceSyncService(
      {} as never,
      {} as never,
      records as never,
      {} as never,
      {} as never,
      graph as never,
    );
    const result = await service.upsertResolved('author-id', 'project-id', {
      syncId: 'd0ad992f-0699-5ca5-8576-82b777d32583',
      recordType: 'DOCUMENT',
      subtype: 'ARC_OUTLINE',
      title: 'Outline',
      sourceRef: 'outlines/outline.md',
      status: 'APPROVED',
      contentMd: '# Outline',
      contentJson: {
        outlineUnits: [
          { stableId: 'arc-1', type: 'ARC', title: 'Arc', order: 1 },
        ],
      },
    });
    expect(records.syncDocument).toHaveBeenCalledTimes(1);
    expect(graph.rebuildFromCloud).toHaveBeenCalledWith(
      'project-id',
      'author-id',
    );
    expect(result).toMatchObject({
      versionId: 'version-2',
      outlineGraphSync: {
        synced: false,
        code: 'OUTLINE_GRAPH_SYNC_PENDING',
        warning: 'GRAPH_FAILURE',
      },
    });
  });

  it('rejects ARC_OUTLINE cloud writes without valid structured units', async () => {
    const records = { syncDocument: jest.fn() };
    const service = new WorkspaceSyncService(
      {} as never,
      {} as never,
      records as never,
      {} as never,
      {} as never,
      { rebuildFromCloud: jest.fn().mockResolvedValue({}) } as never,
    );

    await expect(
      service.upsertResolved('author-id', 'project-id', {
        syncId: 'd0ad992f-0699-5ca5-8576-82b777d32583',
        recordType: 'DOCUMENT',
        subtype: 'ARC_OUTLINE',
        title: 'Outline',
        sourceRef: 'outlines/outline.md',
        status: 'ACTIVE',
        contentMd: '# Outline',
        contentJson: {},
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'CLOUD_OUTLINE_STRUCTURE_INVALID',
      }),
    });
    expect(records.syncDocument).not.toHaveBeenCalled();
  });

  it('allows ARC_OUTLINE Cloud writes with structured semantic units', async () => {
    const records = {
      syncDocument: jest
        .fn()
        .mockResolvedValue({ id: 'outline-id', revision: 1 }),
    };
    const service = new WorkspaceSyncService(
      {} as never,
      {} as never,
      records as never,
      {} as never,
      {} as never,
      { rebuildFromCloud: jest.fn().mockResolvedValue({}) } as never,
    );

    await service.upsertResolved('author-id', 'project-id', {
      syncId: 'd0ad992f-0699-5ca5-8576-82b777d32583',
      recordType: 'DOCUMENT',
      subtype: 'ARC_OUTLINE',
      title: 'Outline',
      sourceRef: 'outlines/outline.md',
      status: 'ACTIVE',
      contentMd: '# Outline',
      contentJson: {
        outlineUnits: [
          { stableId: 'arc-1', type: 'ARC', title: 'Arc', order: 1 },
        ],
      },
    });
    expect(records.syncDocument).toHaveBeenCalledTimes(1);
  });

  it('writes and reads outline canon references through the Cloud API record shape', async () => {
    const reference = {
      type: 'CANON',
      id: 'owner:document:fcd857e9-5097-5b89-802e-e23bac131e63',
      graphNodeId: 'owner:document:fcd857e9-5097-5b89-802e-e23bac131e63',
      ownerType: 'DOCUMENT',
      ownerId: 'fcd857e9-5097-5b89-802e-e23bac131e63',
      sourcePath: 'canon/world.md',
      ownerSourcePath: 'canon/world.md',
      targetKind: 'canon',
    };
    const contentJson = {
      resolutionLevel: 1,
      outlineUnits: [
        {
          stableId: 'l1-001',
          type: 'macro',
          title: 'Opening',
          order: 1,
          references: [reference],
        },
      ],
    };
    const recordRow = {
      id: 'outline-id',
      sync_id: 'd0ad992f-0699-5ca5-8576-82b777d32583',
      document_type: 'ARC_OUTLINE',
      title: 'L1',
      slug: 'l1',
      metadata_json: {
        sourcePath: 'outlines/l1.md',
        sourceLifecycle: 'APPROVED',
      },
      sync_revision: 3,
      sync_deleted_at: null,
    };
    const versionRow = {
      id: 'version-id',
      version_number: 2,
      version_kind: 'WORKING',
      status: 'APPROVED',
      content_md: '## 1. Opening\nA broad opening movement.',
      content_json: contentJson,
    };
    const records = {
      syncDocument: jest.fn().mockResolvedValue({
        id: recordRow.id,
        revision: recordRow.sync_revision,
        versionId: versionRow.id,
        versionNumber: versionRow.version_number,
      }),
      listDocuments: jest
        .fn()
        .mockResolvedValue([{ record: recordRow, version: versionRow }]),
    };
    const projects = {
      resolveAccessible: jest.fn().mockResolvedValue({
        id: 'project-id',
        name: 'Project',
        slug: 'project',
        sync_id: 'project-sync-id',
      }),
    };
    const service = new WorkspaceSyncService(
      {} as never,
      projects as never,
      records as never,
      {} as never,
      {} as never,
      { rebuildFromCloud: jest.fn().mockResolvedValue({}) } as never,
    );

    await service.upsertResolved('author-id', 'project-id', {
      syncId: recordRow.sync_id,
      recordType: 'DOCUMENT',
      subtype: 'ARC_OUTLINE',
      title: recordRow.title,
      sourceRef: 'outlines/l1.md',
      status: 'APPROVED',
      contentMd: versionRow.content_md,
      contentJson,
      expectedRevision: 2,
    });
    const response = await service.listOutlineRecordsForUser(
      'author-id',
      'project-id',
    );

    expect(records.syncDocument).toHaveBeenCalledWith(
      expect.objectContaining({ contentJson }),
    );
    expect(response.records[0].contentJson).toEqual(contentJson);
    expect(
      (
        response.records[0].contentJson?.outlineUnits as Array<{
          references: unknown;
        }>
      )[0].references,
    ).toEqual([reference]);
  });

  it('forwards an explicit version upgrade for document records', async () => {
    const records = {
      syncDocument: jest.fn().mockResolvedValue({
        id: 'cloud-document-id',
        revision: 8,
        versionId: 'version-8-id',
        versionNumber: 8,
      }),
    };
    const service = new WorkspaceSyncService(
      {} as never,
      {} as never,
      records as never,
      {} as never,
      {} as never,
      { rebuildFromCloud: jest.fn().mockResolvedValue({}) } as never,
    );

    await service.upsertResolved('author-id', 'project-id', {
      syncId: 'd0ad992f-0699-5ca5-8576-82b777d32583',
      recordType: 'DOCUMENT',
      subtype: 'ARC_OUTLINE',
      title: 'Outline',
      sourceRef: 'outlines/outline.md',
      status: 'APPROVED',
      contentMd: '# Updated outline',
      contentJson: {
        title: 'Updated outline',
        outlineUnits: [
          { stableId: 'arc-1', type: 'ARC', title: 'Arc', order: 1 },
        ],
      },
      expectedRevision: 7,
      upgradeVersion: true,
    });

    expect(records.syncDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-id',
        authorId: 'author-id',
        subtype: 'ARC_OUTLINE',
        expectedRevision: 7,
        upgradeVersion: true,
      }),
    );
  });
});
