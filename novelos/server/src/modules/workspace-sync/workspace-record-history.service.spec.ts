import { BadRequestException } from '@nestjs/common';
import { WorkspaceRecordHistoryService } from '@server/root/modules/workspace-sync/workspace-record-history.service';

describe('WorkspaceRecordHistoryService', () => {
  const auth = {
    requireAuthor: jest.fn().mockResolvedValue({ id: 'author-1' }),
  };
  const projects = {
    resolveAccessible: jest.fn().mockResolvedValue({ id: 'project-1' }),
  };
  const versions = {
    history: jest.fn().mockResolvedValue({
      ownerId: 'document-1',
      activeVersionId: 'version-2',
      versions: [
        {
          id: 'version-2',
          version_number: 2,
          status: 'APPROVED',
          base_version_id: 'version-1',
          created_at: '2026-09-20T00:00:00.000Z',
          created_by_type: 'AUTHOR',
          created_by_id: 'author-1',
          change_summary: 'Explicit version upgrade',
        },
      ],
    }),
    version: jest.fn().mockResolvedValue({
      ownerId: 'document-1',
      activeVersionId: 'version-2',
      version: {
        id: 'version-1',
        version_number: 1,
        status: 'SUPERSEDED',
        base_version_id: null,
        created_at: '2026-09-19T00:00:00.000Z',
        created_by_type: 'AUTHOR',
        created_by_id: 'author-1',
        change_summary: 'Baseline',
        content_md: '# Old version',
        content_json: { title: 'Old' },
      },
    }),
  };
  const service = new WorkspaceRecordHistoryService(
    auth as never,
    projects as never,
    versions as never,
    {} as never,
  );

  beforeEach(() => jest.clearAllMocks());

  it('keeps history scoped to the accessible owner and maps only that owner versions', async () => {
    const result = await service.list(
      {} as never,
      'project-1',
      'PROJECT_DATA',
      'sync-1',
    );

    expect(projects.resolveAccessible).toHaveBeenCalledWith(
      'author-1',
      'project-1',
      false,
    );
    expect(versions.history).toHaveBeenCalledWith({
      projectId: 'project-1',
      recordType: 'DOCUMENT',
      syncId: 'sync-1',
    });
    expect(result).toMatchObject({
      recordType: 'PROJECT_DATA',
      activeVersionId: 'version-2',
    });
    expect(result.versions[0]).toMatchObject({
      versionNumber: 2,
      isActive: true,
    });
  });

  it('rejects record types without a per-owner version history', async () => {
    await expect(
      service.list({} as never, 'project-1', 'IDEA', 'sync-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(versions.history).not.toHaveBeenCalled();
  });

  it('reads a selected version without changing the active working version', async () => {
    const result = await service.read(
      {} as never,
      'project-1',
      'DOCUMENT',
      'sync-1',
      'version-1',
    );

    expect(versions.version).toHaveBeenCalledWith({
      projectId: 'project-1',
      recordType: 'DOCUMENT',
      syncId: 'sync-1',
      versionId: 'version-1',
    });
    expect(result).toMatchObject({ activeVersionId: 'version-2' });
    expect(result.version).toMatchObject({
      id: 'version-1',
      isActive: false,
      contentMd: '# Old version',
    });
  });

  it('forks an entity release through the matching Cloud RPC', async () => {
    const rpc = jest
      .fn()
      .mockResolvedValue({ data: { versionKind: 'WORKING' }, error: null });
    const entityService = new WorkspaceRecordHistoryService(
      auth as never,
      projects as never,
      versions as never,
      { createServiceRoleClient: () => ({ rpc }) } as never,
    );

    await entityService.forkVersionAsWorking(
      {} as never,
      'project-1',
      'ENTITY',
      'entity-sync-1',
      'release-id',
    );

    expect(rpc).toHaveBeenCalledWith(
      'activate_story_entity_version_from_author',
      {
        p_project_id: 'project-1',
        p_author_id: 'author-1',
        p_sync_id: 'entity-sync-1',
        p_version_id: 'release-id',
      },
    );
  });
});
