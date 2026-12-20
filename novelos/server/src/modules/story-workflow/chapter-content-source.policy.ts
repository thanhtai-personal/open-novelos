import { chooseChapterEditorVersion } from '@server/root/modules/story-workflow/chapter-editor-selection.policy';

type ChapterPointers = {
  id: string;
  current_author_view_version_id?: string | null;
  current_public_version_id?: string | null;
  current_raw_version_id?: string | null;
  current_active_version_id?: string | null;
  current_approved_version_id?: string | null;
};

type ChapterVersion = {
  id: string;
  document_id: string;
  version_kind: string;
  status: string;
  version_number: number;
  created_by_type?: string;
};

export type ChapterContentSource = {
  branch: 'PUBLIC' | 'EDIT' | 'RAW';
  versionId: string;
  versionNumber: number;
  sourceVersionKind: string;
  provisional: boolean;
};

export function selectChapterContentSource(
  document: ChapterPointers,
  versions: ChapterVersion[],
): ChapterContentSource | null {
  const owned = versions.filter(
    (version) => version.document_id === document.id,
  );
  const selected = chooseChapterEditorVersion(document, owned);
  if (!selected) return null;
  // A WORKING-only chapter is the author's unreviewed draft: expose it on the
  // provisional RAW branch; sourceVersionKind keeps the exact stored kind.
  const branch: ChapterContentSource['branch'] =
    selected.version_kind === 'RAW' || selected.version_kind === 'WORKING'
      ? 'RAW'
      : selected.version_kind === 'PUBLIC'
        ? 'PUBLIC'
        : 'EDIT';
  return source(branch, selected);
}

function source(
  branch: ChapterContentSource['branch'],
  version: ChapterVersion,
): ChapterContentSource {
  return {
    branch,
    versionId: version.id,
    versionNumber: version.version_number,
    sourceVersionKind: version.version_kind,
    provisional: branch !== 'PUBLIC' || version.status !== 'PUBLISHED',
  };
}
