import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';
import { WorkspaceRecordsDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-records.data-access';

describe('Workspace timeline after an author reset', () => {
  const projectId = 'test-project-id';

  function setup() {
    const auth = {
      requireAuthor: jest.fn().mockResolvedValue({ id: 'author' }),
    };
    const projects = {
      resolveAccessible: jest.fn().mockResolvedValue({ id: projectId }),
    };
    const records = {
      listTimelineChapterPage: jest.fn().mockResolvedValue({
        chapters: [],
        nextBeforeChapter: null,
      }),
      timelineChapterOwners: jest.fn().mockResolvedValue([]),
      latestTimelineWrittenChapter: jest.fn().mockResolvedValue(0),
      timelineVersions: jest.fn().mockResolvedValue(new Map()),
      timelineCheckpoint: jest.fn().mockResolvedValue({ chapters: [] }),
      timelineProjectData: jest.fn().mockResolvedValue(null),
      timelineFirstInvalidChapter: jest.fn().mockResolvedValue(Infinity),
    };
    // A stale chapter map can outlive its deleted ARC in legacy workspaces.
    // It must not be allowed back into CURRENT timeline.
    const orphanedMap = {
      document: {
        id: 'orphaned-map',
        slug: 'old-plan',
        document_type: 'CHAPTER_OUTLINE',
        metadata_json: { sourceOutlineVersionId: 'deleted-arc-version' },
      },
      version: {
        id: 'orphaned-map-version',
        version_number: 1,
        status: 'APPROVED',
        content_md: '# Legacy planned chapter',
        content_json: {
          resolutionLevel: 7,
          sourceOutlineVersionId: 'deleted-arc-version',
          outlineUnits: [{ stableId: 'OLD-1', chapterNumber: 1 }],
          refinesFrom: [
            {
              outlineId: 'deleted-arc',
              sourceVersionId: 'deleted-arc-version',
              stableId: 'OLD-ARC',
              resolutionLevel: 7,
            },
          ],
        },
      },
    };
    const outlineRecords = {
      listActiveDocuments: jest.fn().mockResolvedValue([orphanedMap]),
    };
    const service = new WorkspaceSyncService(
      auth as never,
      projects as never,
      records as never,
      {} as never,
      {} as never,
      {} as never,
      undefined,
      outlineRecords as never,
    );
    return { service, records, outlineRecords };
  }

  it('excludes an orphaned approved chapter map after its ARC was reset', async () => {
    const { service, records, outlineRecords } = setup();
    expect(await service.chapterTimelinePage({} as never, projectId)).toEqual({
      latestChapter: 0,
      points: [],
      nextBeforeChapter: null,
    });
    expect(outlineRecords.listActiveDocuments).toHaveBeenCalledWith(projectId, {
      documentTypes: ['ARC_OUTLINE', 'CHAPTER_OUTLINE'],
    });
    expect(records.listTimelineChapterPage).toHaveBeenCalledWith(
      projectId,
      null,
      40,
      [],
    );
    expect(records.timelineCheckpoint).not.toHaveBeenCalled();
    expect(records.timelineProjectData).not.toHaveBeenCalled();
  });

  it('keeps a newly approved chapter map that refines the selected live ARC', async () => {
    const { service, records, outlineRecords } = setup();
    const arc = {
      document: {
        id: 'arc-current',
        document_type: 'ARC_OUTLINE',
        metadata_json: {
          sourcePath: 'canon/05-dan-y/current.md',
          sourceAuthority: 'CANON',
        },
      },
      version: {
        id: 'arc-version',
        version_number: 1,
        status: 'APPROVED',
        content_md:
          'Goal: tiến lên. Pressure: bị ép. Turn: biến cố. Choice: lựa chọn. Price: cái giá. Carryover state change: trạng thái đổi.',
        content_json: {
          outlineDepth: 2,
          resolutionLevel: 1,
          outlineSufficiency: {
            readyForChapterMap: true,
            missingResolution: [],
            reasoningSummary: 'ready',
          },
          outlineUnits: [
            { stableId: 'arc-1', type: 'arc', title: 'Arc', order: 1 },
          ],
        },
        knowledge_version: 11,
        created_at: '2026-10-26T13:00:00.000Z',
      },
    };
    const map = {
      document: {
        id: 'map-current',
        document_type: 'CHAPTER_OUTLINE',
        metadata_json: {
          sourcePath: 'canon/06-danh-sach-chuong/current.md',
          sourceAuthority: 'CANON',
        },
      },
      version: {
        id: 'map-version',
        version_number: 1,
        status: 'APPROVED',
        content_md: '',
        content_json: {
          sourceOutlineVersionId: 'arc-version',
          resolutionLevel: 2,
          refinesFrom: [
            {
              outlineId: 'arc-current',
              stableId: 'arc-1',
              sourceVersionId: 'arc-version',
              resolutionLevel: 1,
            },
          ],
          chapters: [{ chapterNumber: 1 }],
          outlineUnits: [
            { stableId: 'chapter-1', type: 'chapter', title: 'One', order: 1 },
          ],
        },
        knowledge_version: 12,
        created_at: '2026-10-26T13:10:00.000Z',
      },
    };
    outlineRecords.listActiveDocuments.mockResolvedValue([arc, map] as never);
    await service.chapterTimelinePage({} as never, projectId);
    expect(records.listTimelineChapterPage).toHaveBeenCalledWith(
      projectId,
      null,
      40,
      ['map-current'],
    );
  });

  it('returns no chapter detail when only an orphaned plan exists', async () => {
    const { service, records } = setup();
    expect(
      await service.chapterTimelineDetailForUser('author', projectId, 1),
    ).toEqual({ point: null, profiles: [] });
    expect(records.timelineChapterOwners).toHaveBeenCalledWith(
      projectId,
      1,
      [],
    );
    expect(records.timelineCheckpoint).not.toHaveBeenCalled();
    expect(records.latestTimelineWrittenChapter).not.toHaveBeenCalled();
  });
});

describe('Cloud timeline SQL source isolation', () => {
  function setup() {
    const query = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      in: jest.fn().mockReturnThis(),
      or: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      not: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      range: jest.fn().mockResolvedValue({ data: [], error: null }),
      then: (resolve: (response: { data: never[]; error: null }) => unknown) =>
        resolve({ data: [], error: null }),
    };
    const access = new WorkspaceRecordsDataAccess(
      { createServiceRoleClient: () => ({ from: () => query }) } as never,
      {} as never,
    );
    return { query, access };
  }

  it('queries manuscript-only after all approved chapter maps are reset', async () => {
    const { query, access } = setup();
    await access.timelineChapterOwners('project', 1, []);
    expect(query.or).toHaveBeenCalledWith('document_type.eq.CHAPTER');
    expect(query.is).toHaveBeenCalledWith('sync_deleted_at', null);
  });

  it('allows only live chapter map UUIDs alongside manuscripts', async () => {
    const { query, access } = setup();
    const liveMapId = 'fbca5bae-4f01-59a6-a2da-c318bd898deb';
    await access.listTimelineChapterPage('project', null, 10, [
      liveMapId,
      'not-a-uuid',
    ]);
    expect(query.or).toHaveBeenCalledWith(
      `document_type.eq.CHAPTER,id.in.(${liveMapId})`,
    );
    expect(query.is).toHaveBeenCalledWith('sync_deleted_at', null);
  });
});
