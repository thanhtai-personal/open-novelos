import { selectChapterContentSource } from '@server/root/modules/story-workflow/chapter-content-source.policy';

const versions = [
  {
    id: 'edit-13',
    document_id: 'chapter-1',
    version_kind: 'EDIT',
    status: 'DRAFT',
    version_number: 13,
  },
  {
    id: 'raw-14',
    document_id: 'chapter-1',
    version_kind: 'RAW',
    status: 'RAW',
    version_number: 14,
  },
  {
    id: 'public-12',
    document_id: 'chapter-1',
    version_kind: 'PUBLIC',
    status: 'PUBLISHED',
    version_number: 12,
  },
];

describe('selectChapterContentSource — editor Active, current Public, then latest RAW', () => {
  it('chooses explicit editor Active before a higher version', () => {
    expect(
      selectChapterContentSource(
        {
          id: 'chapter-1',
          current_author_view_version_id: 'edit-13',
          current_raw_version_id: 'raw-14',
          current_public_version_id: 'public-12',
        },
        versions,
      ),
    ).toMatchObject({
      branch: 'EDIT',
      versionId: 'edit-13',
      versionNumber: 13,
      provisional: true,
    });
  });

  it('allows the same PUBLIC version to be both editor Active and reader Public', () => {
    expect(
      selectChapterContentSource(
        {
          id: 'chapter-1',
          current_author_view_version_id: 'public-12',
          current_public_version_id: 'public-12',
          current_raw_version_id: 'raw-14',
        },
        versions,
      ),
    ).toMatchObject({
      branch: 'PUBLIC',
      versionId: 'public-12',
      versionNumber: 12,
      provisional: false,
    });
  });

  it('chooses current Public when editor Active is unset, even if RAW is newer', () => {
    expect(
      selectChapterContentSource(
        {
          id: 'chapter-1',
          current_author_view_version_id: null,
          current_raw_version_id: 'raw-14',
          current_public_version_id: 'public-12',
        },
        versions,
      ),
    ).toMatchObject({
      branch: 'PUBLIC',
      versionId: 'public-12',
      versionNumber: 12,
      provisional: false,
    });
  });

  it('chooses highest-numbered RAW only when Active and Public are absent', () => {
    expect(
      selectChapterContentSource(
        {
          id: 'chapter-1',
          current_author_view_version_id: null,
          current_public_version_id: null,
        },
        versions,
      ),
    ).toMatchObject({
      branch: 'RAW',
      versionId: 'raw-14',
      versionNumber: 14,
    });
  });

  it('keeps a historical PUBLIC explicitly selected as Active distinct from reader PUBLIC', () => {
    const historic = {
      id: 'public-11',
      document_id: 'chapter-1',
      version_kind: 'PUBLIC',
      status: 'SUPERSEDED',
      version_number: 11,
    };
    expect(
      selectChapterContentSource(
        {
          id: 'chapter-1',
          current_author_view_version_id: 'public-11',
          current_public_version_id: 'public-12',
        },
        [...versions, historic],
      ),
    ).toMatchObject({
      branch: 'PUBLIC',
      versionId: 'public-11',
      provisional: true,
    });
  });

  it('does not select a newer EDIT when Active and Public are absent', () => {
    const edit = {
      id: 'edit-15',
      document_id: 'chapter-1',
      version_kind: 'EDIT',
      status: 'DRAFT',
      version_number: 15,
    };
    expect(
      selectChapterContentSource(
        {
          id: 'chapter-1',
          current_author_view_version_id: null,
        },
        [...versions, edit],
      ),
    ).toMatchObject({
      branch: 'RAW',
      versionId: 'raw-14',
    });
  });

  it('fails closed when selected Active does not resolve', () => {
    expect(
      selectChapterContentSource(
        {
          id: 'chapter-1',
          current_author_view_version_id: 'unknown',
          current_raw_version_id: 'raw-14',
        },
        versions,
      ),
    ).toBeNull();
  });

  it('never uses another chapter version as fallback', () => {
    const external = {
      id: 'raw-99',
      document_id: 'chapter-2',
      version_kind: 'RAW',
      status: 'RAW',
      version_number: 99,
    };
    expect(
      selectChapterContentSource(
        {
          id: 'chapter-1',
          current_author_view_version_id: null,
        },
        [...versions, external],
      ),
    ).toMatchObject({
      versionId: 'raw-14',
    });
  });

  it('does not use legacy APPROVED when Active, Public and RAW are absent', () => {
    const legacy = {
      id: 'approved-1',
      document_id: 'chapter-1',
      version_kind: 'APPROVED',
      status: 'APPROVED',
      version_number: 1,
    };
    expect(
      selectChapterContentSource(
        {
          id: 'chapter-1',
          current_author_view_version_id: null,
          current_approved_version_id: 'approved-1',
        },
        [legacy],
      ),
    ).toBeNull();
  });

  it('returns null when no versions exist', () => {
    expect(selectChapterContentSource({ id: 'chapter-1' }, [])).toBeNull();
  });
});
