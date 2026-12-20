import { isCurrentSettledChapterManuscript } from '@server/root/modules/story-workflow/story-content-visibility.util';

describe('isCurrentSettledChapterManuscript', () => {
  it('accepts the resolver-selected RAW when Active and Public pointers are absent', () => {
    expect(
      isCurrentSettledChapterManuscript(
        {
          document_type: 'CHAPTER',
          current_author_view_version_id: null,
          current_public_version_id: null,
          current_raw_version_id: null,
        },
        {
          id: 'latest-raw',
          version_kind: 'RAW',
          status: 'RAW',
        },
      ),
    ).toBe(true);
  });

  it('requires the explicit editor Active pointer when one exists', () => {
    expect(
      isCurrentSettledChapterManuscript(
        {
          document_type: 'CHAPTER',
          current_author_view_version_id: 'selected-edit',
          current_public_version_id: null,
          current_raw_version_id: 'latest-raw',
        },
        {
          id: 'latest-raw',
          version_kind: 'RAW',
          status: 'RAW',
        },
      ),
    ).toBe(false);
  });

  it('uses the current reader Public pointer before RAW', () => {
    expect(
      isCurrentSettledChapterManuscript(
        {
          document_type: 'CHAPTER',
          current_author_view_version_id: null,
          current_public_version_id: 'public-current',
          current_raw_version_id: 'latest-raw',
        },
        {
          id: 'public-current',
          version_kind: 'PUBLIC',
          status: 'PUBLISHED',
        },
      ),
    ).toBe(true);
  });
});
