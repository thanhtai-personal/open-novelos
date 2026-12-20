import {
  chapterEditorCandidates,
  chooseChapterEditorVersion,
} from '@server/root/modules/story-workflow/chapter-editor-selection.policy';

const versions = [
  { id: 'edit-13', version_kind: 'EDIT', status: 'DRAFT', version_number: 13 },
  { id: 'raw-14', version_kind: 'RAW', status: 'RAW', version_number: 14 },
  {
    id: 'public-12',
    version_kind: 'PUBLIC',
    status: 'PUBLISHED',
    version_number: 12,
  },
  {
    id: 'legacy-3',
    version_kind: 'APPROVED',
    status: 'APPROVED',
    version_number: 3,
  },
];

describe('chapter source candidates', () => {
  it('returns only the highest-priority pointer so a stale Active cannot fall through to Public or RAW', () => {
    expect(
      chapterEditorCandidates({
        current_author_view_version_id: 'missing-active',
        current_public_version_id: 'public-12',
        current_raw_version_id: 'raw-14',
      }),
    ).toEqual([
      {
        id: 'missing-active',
        kinds: ['RAW', 'EDIT', 'PUBLIC'],
        statuses: ['RAW', 'DRAFT', 'PUBLISHED', 'SUPERSEDED'],
      },
    ]);
  });

  it('uses Public before RAW when Active is unset', () => {
    expect(
      chapterEditorCandidates({
        current_author_view_version_id: null,
        current_public_version_id: 'public-12',
        current_raw_version_id: 'raw-14',
      })[0]?.id,
    ).toBe('public-12');
  });
});

describe('chapter source: editor Active, current Public, then latest RAW', () => {
  it('prefers the explicit Active EDIT even when RAW has a higher number', () => {
    expect(
      chooseChapterEditorVersion(
        {
          current_author_view_version_id: 'edit-13',
          current_raw_version_id: 'raw-14',
        },
        versions,
      )?.id,
    ).toBe('edit-13');
  });

  it('can select a PUBLIC that is also the reader-facing Public', () => {
    expect(
      chooseChapterEditorVersion(
        {
          current_author_view_version_id: 'public-12',
          current_public_version_id: 'public-12',
          current_raw_version_id: 'raw-14',
        },
        versions,
      )?.id,
    ).toBe('public-12');
  });

  it('prefers an explicitly selected historical PUBLIC over a newer RAW', () => {
    const historical = {
      id: 'public-old',
      version_kind: 'PUBLIC',
      status: 'SUPERSEDED',
      version_number: 4,
    };
    expect(
      chooseChapterEditorVersion(
        {
          current_author_view_version_id: historical.id,
          current_public_version_id: 'public-12',
        },
        [...versions, historical],
      )?.id,
    ).toBe(historical.id);
  });

  it('uses current Public when editor Active is unset, even if RAW is newer', () => {
    expect(
      chooseChapterEditorVersion(
        {
          current_author_view_version_id: null,
          current_public_version_id: 'public-12',
          current_edit_version_id: 'edit-13',
          current_raw_version_id: 'raw-14',
        },
        versions,
      )?.id,
    ).toBe('public-12');
  });

  it('uses the highest-numbered RAW only when both Active and Public are unset', () => {
    expect(
      chooseChapterEditorVersion(
        {
          current_author_view_version_id: null,
          current_public_version_id: null,
          current_edit_version_id: 'edit-13',
          current_raw_version_id: 'raw-14',
        },
        versions,
      )?.id,
    ).toBe('raw-14');
  });

  it('does not select a newer EDIT when no Active or Public exists', () => {
    expect(
      chooseChapterEditorVersion(
        {
          current_author_view_version_id: null,
          current_raw_version_id: 'raw-14',
          current_edit_version_id: 'edit-15',
        },
        [
          ...versions,
          {
            id: 'edit-15',
            version_kind: 'EDIT',
            status: 'DRAFT',
            version_number: 15,
          },
        ],
      )?.id,
    ).toBe('raw-14');
  });

  it('fails closed when the current Public pointer is invalid', () => {
    expect(
      chooseChapterEditorVersion(
        {
          current_author_view_version_id: null,
          current_public_version_id: 'missing-public',
          current_raw_version_id: 'raw-14',
        },
        versions,
      ),
    ).toBeNull();
  });

  it('does not silently choose another version when Active points to a missing version', () => {
    expect(
      chooseChapterEditorVersion(
        {
          current_author_view_version_id: 'missing',
          current_raw_version_id: 'raw-14',
        },
        versions,
      ),
    ).toBeNull();
  });

  it('does not fall back to legacy APPROVED when Active, Public and RAW are absent', () => {
    expect(
      chooseChapterEditorVersion(
        {
          current_author_view_version_id: null,
          current_raw_version_id: null,
        },
        versions.filter((v) => v.version_kind === 'APPROVED'),
      ),
    ).toBeNull();
  });
});
