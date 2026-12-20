import { WorkspaceRecordsDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-records.data-access';
import { WorkspaceRecordVersionsDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-record-versions.data-access';
import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';

describe('Workspace snapshot approval boundary', () => {
  it.each(['DOCUMENT', 'ENTITY'])(
    '%s never falls back to a pending proposal and preserves empty tombstones',
    async (kind) => {
      const pointer =
        kind === 'DOCUMENT' ? 'current_active_version_id' : 'active_version_id';
      const rows = [
        { id: 'pending-only', [pointer]: null, sync_deleted_at: null },
        { id: 'approved', [pointer]: 'active', sync_deleted_at: null },
        { id: 'invalid-pointer', [pointer]: 'pending', sync_deleted_at: null },
        { id: 'deleted', [pointer]: null, sync_deleted_at: '2026-09-05' },
      ];
      const query = {
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        range: jest.fn().mockResolvedValue({ data: rows, error: null }),
      };
      const versions = new Map([
        [
          'pending-only',
          [
            {
              id: 'pending',
              status: 'PENDING_REVIEW',
              content_md: 'unapproved',
            },
          ],
        ],
        [
          'approved',
          [
            { id: 'new-pending', status: 'PENDING_REVIEW' },
            { id: 'active', status: 'APPROVED', content_md: 'approved source' },
          ],
        ],
        ['invalid-pointer', [{ id: 'pending', status: 'PENDING_REVIEW' }]],
        [
          'deleted',
          [
            {
              id: 'pending',
              status: 'PENDING_REVIEW',
              content_md: 'unapproved',
            },
          ],
        ],
      ]);
      const access = new WorkspaceRecordsDataAccess(
        { createServiceRoleClient: () => ({ from: () => query }) } as never,
        {
          documents: () => Promise.resolve(versions),
          entities: () => Promise.resolve(versions),
        } as never,
      );
      const actual =
        kind === 'DOCUMENT'
          ? await access.listDocuments('project')
          : await access.listEntities('project');
      expect(actual.map(({ record }) => record.id)).toEqual([
        'approved',
        'deleted',
      ]);
      expect(actual[0].version?.content_md).toBe('approved source');
      expect(actual[1].version).toBeNull();
      expect(JSON.stringify(actual)).not.toContain('unapproved');
    },
  );

  it('shows a chapter with only its current Raw branch without promoting a pending proposal', async () => {
    const rows = [
      {
        id: 'raw-chapter',
        document_type: 'CHAPTER',
        current_active_version_id: null,
        current_raw_version_id: 'raw-current',
        sync_deleted_at: null,
      },
      {
        id: 'ordinary-pending',
        document_type: 'CANON',
        current_active_version_id: null,
        current_raw_version_id: null,
        sync_deleted_at: null,
      },
    ];
    const query = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      range: jest.fn().mockResolvedValue({ data: rows, error: null }),
    };
    const versions = new Map([
      [
        'raw-chapter',
        [
          {
            id: 'raw-old',
            version_kind: 'RAW',
            status: 'RAW',
            version_number: 1,
            content_md: 'old',
          },
          {
            id: 'raw-current',
            version_kind: 'RAW',
            status: 'RAW',
            version_number: 2,
            content_md: 'current Raw',
          },
        ],
      ],
      [
        'ordinary-pending',
        [{ id: 'pending', version_kind: 'PROPOSAL', status: 'PENDING_REVIEW' }],
      ],
    ]);
    const access = new WorkspaceRecordsDataAccess(
      { createServiceRoleClient: () => ({ from: () => query }) } as never,
      { documents: () => Promise.resolve(versions) } as never,
    );

    const actual = await access.listDocuments('project');
    expect(actual.map(({ record }) => record.id)).toEqual(['raw-chapter']);
    expect(actual[0].version?.content_md).toBe('current Raw');
    expect(actual[0].version?.version_kind).toBe('RAW');
  });

  it('returns the current Raw beside Approved without duplicating the sync record', async () => {
    const query = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      range: jest.fn().mockResolvedValue({
        data: [
          {
            id: 'chapter-1',
            document_type: 'CHAPTER',
            current_active_version_id: 'approved-1',
            current_raw_version_id: 'raw-2',
            current_approved_version_id: 'approved-1',
            sync_deleted_at: null,
          },
        ],
        error: null,
      }),
    };
    const versions = new Map([
      [
        'chapter-1',
        [
          {
            id: 'raw-2',
            version_kind: 'RAW',
            status: 'RAW',
            version_number: 2,
            content_md: 'Raw still here',
          },
          {
            id: 'approved-1',
            version_kind: 'APPROVED',
            status: 'APPROVED',
            version_number: 3,
            content_md: 'Approved prose',
          },
        ],
      ],
    ]);
    const access = new WorkspaceRecordsDataAccess(
      { createServiceRoleClient: () => ({ from: () => query }) } as never,
      { documents: () => Promise.resolve(versions) } as never,
    );

    const actual = await access.listDocuments('project');
    expect(actual).toHaveLength(1);
    expect(actual[0].version?.id).toBe('approved-1');
    expect(actual[0].rawVersion?.id).toBe('raw-2');
    expect(actual[0].approvedVersion).toBeNull();
  });

  it('keeps author Working active while exposing the independent Approved branch for publication', async () => {
    const query = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      range: jest.fn().mockResolvedValue({
        data: [
          {
            id: 'chapter-1',
            document_type: 'CHAPTER',
            current_active_version_id: 'working-3',
            current_raw_version_id: 'raw-2',
            current_approved_version_id: 'approved-1',
            sync_deleted_at: null,
          },
        ],
        error: null,
      }),
    };
    const versions = new Map([
      [
        'chapter-1',
        [
          {
            id: 'working-3',
            version_kind: 'WORKING',
            status: 'APPROVED',
            content_md: 'Author Working',
          },
          {
            id: 'raw-2',
            version_kind: 'RAW',
            status: 'RAW',
            content_md: 'AI Raw',
          },
          {
            id: 'approved-1',
            version_kind: 'APPROVED',
            status: 'APPROVED',
            content_md: 'Approved prose',
          },
        ],
      ],
    ]);
    const access = new WorkspaceRecordsDataAccess(
      { createServiceRoleClient: () => ({ from: () => query }) } as never,
      { documents: () => Promise.resolve(versions) } as never,
    );

    const actual = await access.listDocuments('project');
    expect(actual).toHaveLength(1);
    expect(actual[0].version?.id).toBe('working-3');
    expect(actual[0].rawVersion?.id).toBe('raw-2');
    expect(actual[0].approvedVersion?.id).toBe('approved-1');
    expect(query.select).toHaveBeenCalledWith(
      expect.stringContaining('current_approved_version_id'),
    );
  });

  it('loads only versions referenced by current document pointers', async () => {
    const query = {
      select: jest.fn().mockReturnThis(),
      in: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      range: jest.fn().mockResolvedValue({
        data: [
          {
            id: 'raw-current',
            document_id: 'raw-chapter',
            version_kind: 'RAW',
            status: 'RAW',
          },
        ],
        error: null,
      }),
    };
    const access = new WorkspaceRecordVersionsDataAccess({
      createServiceRoleClient: () => ({ from: () => query }),
    } as never);
    const result = await access.documents([
      {
        id: 'raw-chapter',
        current_active_version_id: null,
        current_raw_version_id: 'raw-current',
        current_approved_version_id: 'approved-current',
      },
    ]);
    expect(query.in).toHaveBeenCalledWith('id', [
      'raw-current',
      'approved-current',
    ]);
    expect(query.in).not.toHaveBeenCalledWith('document_id', expect.anything());
    expect(query.in).not.toHaveBeenCalledWith(
      'version_kind',
      expect.anything(),
    );
    expect(result.get('raw-chapter')?.[0]?.id).toBe('raw-current');
  });

  it('loads only the active entity versions', async () => {
    const query = {
      select: jest.fn().mockReturnThis(),
      in: jest.fn().mockReturnThis(),
      range: jest.fn().mockResolvedValue({
        data: [
          { id: 'entity-version', entity_id: 'entity-1', status: 'APPROVED' },
        ],
        error: null,
      }),
    };
    const access = new WorkspaceRecordVersionsDataAccess({
      createServiceRoleClient: () => ({ from: () => query }),
    } as never);
    const result = await access.entities([
      { id: 'entity-1', active_version_id: 'entity-version' },
      { id: 'entity-without-version', active_version_id: null },
    ]);
    expect(query.in).toHaveBeenCalledWith('id', ['entity-version']);
    expect(query.in).not.toHaveBeenCalledWith('entity_id', expect.anything());
    expect(result.get('entity-1')?.[0]?.id).toBe('entity-version');
  });

  it('labels a Raw-only chapter as Raw even if legacy source metadata says approved', async () => {
    const service = new WorkspaceSyncService(
      {} as never,
      {
        resolveAccessible: jest
          .fn()
          .mockResolvedValue({ id: 'project-1', name: 'Story', slug: 'story' }),
      } as never,
      {
        listDocuments: jest.fn().mockResolvedValue([
          {
            record: {
              id: 'chapter-1',
              sync_id: 'sync-1',
              sync_revision: 1,
              sync_deleted_at: null,
              document_type: 'CHAPTER',
              slug: 'chapter-1',
              title: 'Chapter 1',
              metadata_json: { sourceLifecycle: 'APPROVED' },
            },
            version: {
              id: 'raw-1',
              version_number: 1,
              version_kind: 'RAW',
              status: 'RAW',
              content_md: 'Raw prose',
              content_json: null,
            },
          },
        ]),
        listEntities: jest.fn().mockResolvedValue([]),
      } as never,
      {
        listIdeas: jest.fn().mockResolvedValue([]),
        listMotifs: jest.fn().mockResolvedValue([]),
      } as never,
      { list: jest.fn().mockResolvedValue([]) } as never,
      {} as never,
    );
    const snapshot = await service.snapshotForUser('author-1', 'project-1');
    expect(snapshot.records[0]).toMatchObject({
      status: 'RAW',
      versionKind: 'RAW',
      contentMd: 'Raw prose',
    });
    expect(snapshot.chapterRawRecords).toEqual([]);
  });

  it('exposes Raw separately from the sync snapshot when Approved exists', async () => {
    const service = new WorkspaceSyncService(
      {} as never,
      {
        resolveAccessible: jest
          .fn()
          .mockResolvedValue({ id: 'project-1', name: 'Story', slug: 'story' }),
      } as never,
      {
        listDocuments: jest.fn().mockResolvedValue([
          {
            record: {
              id: 'chapter-1',
              sync_id: 'sync-1',
              sync_revision: 5,
              sync_deleted_at: null,
              document_type: 'CHAPTER',
              slug: 'chapter-1',
              title: 'Chapter 1',
              metadata_json: { sourceLifecycle: 'APPROVED' },
            },
            version: {
              id: 'approved-1',
              version_number: 3,
              version_kind: 'APPROVED',
              status: 'APPROVED',
              content_md: 'Approved prose',
              content_json: null,
            },
            rawVersion: {
              id: 'raw-2',
              version_number: 4,
              version_kind: 'RAW',
              status: 'RAW',
              content_md: 'Raw still here',
              content_json: null,
            },
          },
        ]),
        listEntities: jest.fn().mockResolvedValue([]),
      } as never,
      {
        listIdeas: jest.fn().mockResolvedValue([]),
        listMotifs: jest.fn().mockResolvedValue([]),
      } as never,
      { list: jest.fn().mockResolvedValue([]) } as never,
      {} as never,
    );

    const snapshot = await service.snapshotForUser('author-1', 'project-1');
    expect(snapshot.records).toHaveLength(1);
    expect(snapshot.records[0]).toMatchObject({
      versionId: 'approved-1',
      contentMd: 'Approved prose',
    });
    expect(snapshot.chapterRawRecords).toHaveLength(1);
    expect(snapshot.chapterRawRecords[0]).toMatchObject({
      syncId: 'sync-1',
      versionId: 'raw-2',
      versionKind: 'RAW',
      status: 'RAW',
      contentMd: 'Raw still here',
    });
  });

  it('exposes Approved separately for publishing without replacing author Working', async () => {
    const service = new WorkspaceSyncService(
      {} as never,
      {
        resolveAccessible: jest
          .fn()
          .mockResolvedValue({ id: 'project-1', name: 'Story', slug: 'story' }),
      } as never,
      {
        listDocuments: jest.fn().mockResolvedValue([
          {
            record: {
              id: 'chapter-1',
              sync_id: 'sync-1',
              sync_revision: 5,
              sync_deleted_at: null,
              document_type: 'CHAPTER',
              slug: 'chapter-1',
              title: 'Chapter 1',
              metadata_json: { chapterNumber: 1 },
            },
            version: {
              id: 'working-3',
              version_number: 5,
              version_kind: 'WORKING',
              status: 'APPROVED',
              content_md: 'Author Working',
              content_json: null,
            },
            rawVersion: {
              id: 'raw-2',
              version_number: 4,
              version_kind: 'RAW',
              status: 'RAW',
              content_md: 'AI Raw',
              content_json: null,
            },
            approvedVersion: {
              id: 'approved-1',
              version_number: 3,
              version_kind: 'APPROVED',
              status: 'APPROVED',
              content_md: 'Approved prose',
              content_json: null,
            },
          },
        ]),
        listEntities: jest.fn().mockResolvedValue([]),
      } as never,
      {
        listIdeas: jest.fn().mockResolvedValue([]),
        listMotifs: jest.fn().mockResolvedValue([]),
      } as never,
      { list: jest.fn().mockResolvedValue([]) } as never,
      {} as never,
    );

    const snapshot = await service.snapshotForUser('author-1', 'project-1');
    expect(snapshot.records[0]).toMatchObject({
      versionId: 'working-3',
      contentMd: 'Author Working',
    });
    expect(snapshot.chapterRawRecords[0]).toMatchObject({
      versionId: 'raw-2',
      contentMd: 'AI Raw',
    });
    expect(snapshot.chapterApprovedRecords).toHaveLength(1);
    expect(snapshot.chapterApprovedRecords[0]).toMatchObject({
      syncId: 'sync-1',
      versionId: 'approved-1',
      versionKind: 'APPROVED',
      status: 'APPROVED',
      contentMd: 'Approved prose',
      chapterNumber: 1,
    });
  });

  it('exposes the authoritative chapter number from document metadata without changing prose', async () => {
    const service = new WorkspaceSyncService(
      {} as never,
      {
        resolveAccessible: jest
          .fn()
          .mockResolvedValue({ id: 'project-1', name: 'Story', slug: 'story' }),
      } as never,
      {
        listDocuments: jest.fn().mockResolvedValue([
          {
            record: {
              id: 'chapter-12',
              sync_id: 'sync-12',
              sync_revision: 1,
              sync_deleted_at: null,
              document_type: 'CHAPTER',
              slug: 'chapter-12',
              title: 'Tên chương không có số',
              metadata_json: {
                chapterNumber: 12,
                sourcePath: 'drafts/custom-name.md',
              },
            },
            version: {
              id: 'approved-12',
              version_number: 2,
              version_kind: 'APPROVED',
              status: 'APPROVED',
              content_md: 'Approved prose',
              content_json: null,
            },
          },
        ]),
        listEntities: jest.fn().mockResolvedValue([]),
      } as never,
      {
        listIdeas: jest.fn().mockResolvedValue([]),
        listMotifs: jest.fn().mockResolvedValue([]),
      } as never,
      { list: jest.fn().mockResolvedValue([]) } as never,
      {} as never,
    );

    const snapshot = await service.snapshotForUser('author-1', 'project-1');
    expect(snapshot.records[0]).toMatchObject({
      chapterNumber: 12,
      contentMd: 'Approved prose',
    });
  });
});
