import { WorkspaceRecordVersionsDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-record-versions.data-access';
import { chooseChapterEditorVersion } from '@server/root/modules/story-workflow/chapter-editor-selection.policy';

describe('WorkspaceRecordVersionsDataAccess chapter history', () => {
  it('loads the latest RAW from the owner group when Active and Public pointers are absent', async () => {
    const owner = {
      id: 'chapter-owner',
      document_type: 'CHAPTER',
      current_active_version_id: null,
      current_author_view_version_id: null,
      current_public_version_id: null,
      current_raw_version_id: null,
      current_edit_version_id: 'edit-v19',
      current_approved_version_id: null,
    };
    const query = {
      select: jest.fn().mockReturnThis(),
      in: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      range: jest.fn().mockResolvedValue({
        data: [
          {
            id: 'edit-v19',
            document_id: owner.id,
            version_number: 19,
            version_kind: 'EDIT',
            status: 'DRAFT',
            content_md: 'newer EDIT',
            content_json: null,
          },
        ],
        error: null,
      }),
      order: jest.fn().mockResolvedValue({
        data: [
          {
            id: 'raw-v17',
            document_id: owner.id,
            version_number: 17,
            version_kind: 'RAW',
            status: 'RAW',
            content_md: 'latest RAW',
            content_json: null,
          },
          {
            id: 'raw-v12',
            document_id: owner.id,
            version_number: 12,
            version_kind: 'RAW',
            status: 'RAW',
            content_md: 'older RAW',
            content_json: null,
          },
        ],
        error: null,
      }),
    };
    const access = new WorkspaceRecordVersionsDataAccess({
      createServiceRoleClient: () => ({
        from: jest.fn().mockReturnValue(query),
      }),
    } as never);

    const versions = await access.documents([owner]);

    expect(versions.get(owner.id)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'edit-v19', version_number: 19 }),
        expect.objectContaining({
          id: 'raw-v17',
          version_number: 17,
          content_md: 'latest RAW',
        }),
      ]),
    );
    expect(
      chooseChapterEditorVersion(owner, versions.get(owner.id) ?? [])?.id,
    ).toBe('raw-v17');
    expect(query.in).toHaveBeenCalledWith('document_id', [owner.id]);
    expect(query.eq).toHaveBeenCalledWith('version_kind', 'RAW');
    expect(query.eq).toHaveBeenCalledWith('status', 'RAW');
    expect(query.order).toHaveBeenCalledWith('version_number', {
      ascending: false,
    });
  });

  it('keeps previous author releases available beside chapter branches', async () => {
    const ownerQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: 'chapter-owner',
          document_type: 'CHAPTER',
          current_active_version_id: 'working-5',
          current_author_view_version_id: 'edit-6',
          current_raw_version_id: 'raw-3',
          current_edit_version_id: 'edit-6',
          current_approved_version_id: null,
          current_public_version_id: null,
        },
        error: null,
      }),
    };
    const versionQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      order: jest.fn().mockResolvedValue({
        data: [
          { id: 'working-5', version_kind: 'WORKING' },
          { id: 'edit-6', version_kind: 'EDIT' },
          { id: 'release-4', version_kind: 'RELEASE' },
          { id: 'raw-3', version_kind: 'RAW' },
          { id: 'proposal-2', version_kind: 'PROPOSAL' },
        ],
        error: null,
      }),
    };
    const access = new WorkspaceRecordVersionsDataAccess({
      createServiceRoleClient: () => ({
        from: (table: string) =>
          table === 'story_documents' ? ownerQuery : versionQuery,
      }),
    } as never);

    const history = await access.history({
      projectId: 'project-1',
      recordType: 'DOCUMENT',
      syncId: 'sync-1',
    });

    expect(history?.versions.map((version) => version.id)).toEqual([
      'working-5',
      'edit-6',
      'release-4',
      'raw-3',
    ]);
    expect(history?.branchVersionIds?.raw).toBe('raw-3');
    expect(history?.branchVersionIds?.edit).toBe('edit-6');
    expect(history?.activeVersionId).toBe('edit-6');
    expect(ownerQuery.select).toHaveBeenCalledWith(
      expect.stringContaining('current_author_view_version_id'),
    );
  });

  it('marks a chapter snapshot active by the author selection, not the legacy working pointer', async () => {
    const ownerQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: 'chapter-owner',
          document_type: 'CHAPTER',
          current_active_version_id: 'working-5',
          current_author_view_version_id: 'edit-6',
        },
        error: null,
      }),
    };
    const versionQuery = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: {
          id: 'edit-6',
          version_number: 6,
          version_kind: 'EDIT',
          status: 'DRAFT',
          content_md: 'Selected prose',
          content_json: null,
        },
        error: null,
      }),
    };
    const access = new WorkspaceRecordVersionsDataAccess({
      createServiceRoleClient: () => ({
        from: (table: string) =>
          table === 'story_documents' ? ownerQuery : versionQuery,
      }),
    } as never);

    const snapshot = await access.version({
      projectId: 'project-1',
      recordType: 'DOCUMENT',
      syncId: 'sync-1',
      versionId: 'edit-6',
    });
    expect(snapshot?.activeVersionId).toBe('edit-6');
    expect(ownerQuery.select).toHaveBeenCalledWith(
      expect.stringContaining('current_author_view_version_id'),
    );
  });
});
