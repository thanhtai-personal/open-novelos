import { StoryChapterIndexDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-chapter-index.data-access';

describe('StoryChapterIndexDataAccess published chapters', () => {
  it('lists only chapters whose active PUBLIC pointer resolves to a published snapshot', async () => {
    const documents = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      not: jest.fn().mockReturnThis(),
      range: jest.fn().mockResolvedValue({
        data: [
          { id: 'published', current_public_version_id: 'public-v1' },
          { id: 'invalid', current_public_version_id: 'raw-v2' },
          { id: 'wrong-owner', current_public_version_id: 'other-public-v3' },
          { id: 'unpublished', current_public_version_id: null },
        ],
        error: null,
      }),
    };
    const versions = {
      select: jest.fn().mockReturnThis(),
      in: jest.fn().mockResolvedValue({
        data: [
          {
            id: 'public-v1',
            document_id: 'published',
            version_kind: 'PUBLIC',
            status: 'PUBLISHED',
          },
          {
            id: 'raw-v2',
            document_id: 'invalid',
            version_kind: 'RAW',
            status: 'RAW',
          },
          {
            id: 'other-public-v3',
            document_id: 'other',
            version_kind: 'PUBLIC',
            status: 'PUBLISHED',
          },
        ],
        error: null,
      }),
    };
    const from = jest.fn((table: string) =>
      table === 'story_documents' ? documents : versions,
    );
    const access = new StoryChapterIndexDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never);

    const rows = await access.listPublished('project-1');

    expect(documents.not).toHaveBeenCalledWith(
      'current_public_version_id',
      'is',
      null,
    );
    expect(versions.in).toHaveBeenCalledWith('id', [
      'public-v1',
      'raw-v2',
      'other-public-v3',
    ]);
    expect(rows.map(({ document }) => document.id)).toEqual(['published']);
  });
});
