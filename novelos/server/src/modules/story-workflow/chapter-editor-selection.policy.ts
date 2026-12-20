export type ChapterEditorPointers = {
  current_author_view_version_id?: string | null;
  current_public_version_id?: string | null;
  current_edit_version_id?: string | null;
  current_raw_version_id?: string | null;
  current_approved_version_id?: string | null;
  current_active_version_id?: string | null;
};
export function chapterEditorCandidates<
  T extends Partial<Record<keyof ChapterEditorPointers, unknown>>,
>(owner: T) {
  // Return one authoritative pointer only. If it is stale or invalid, the
  // caller must fail closed rather than silently falling through to another
  // branch and presenting a different manuscript as the selected source.
  const selected = owner.current_author_view_version_id
    ? [
        owner.current_author_view_version_id,
        ['RAW', 'EDIT', 'PUBLIC'],
        ['RAW', 'DRAFT', 'PUBLISHED', 'SUPERSEDED'],
      ]
    : owner.current_public_version_id
      ? [owner.current_public_version_id, ['PUBLIC'], ['PUBLISHED']]
      : owner.current_raw_version_id
        ? [owner.current_raw_version_id, ['RAW'], ['RAW']]
        : null;
  return selected
    ? [
        {
          id: selected[0] as string,
          kinds: selected[1] as string[],
          statuses: selected[2] as string[],
        },
      ]
    : [];
}

export function chooseChapterEditorVersion<
  T extends {
    id: string;
    version_kind: string;
    status: string;
    version_number?: number;
  },
>(owner: ChapterEditorPointers, versions: readonly T[]): T | null {
  const owned = versions;

  // The author's explicit editor selection is authoritative, even when it is
  // an older version. A broken pointer fails closed; never silently substitute.
  if (owner.current_author_view_version_id) {
    const selected = owned.find(
      (version) => version.id === owner.current_author_view_version_id,
    );
    return selected &&
      ['RAW', 'EDIT', 'PUBLIC'].includes(selected.version_kind) &&
      ['RAW', 'DRAFT', 'PUBLISHED', 'SUPERSEDED'].includes(selected.status)
      ? selected
      : null;
  }

  // Without an editor selection, use the reader-facing publication.
  if (owner.current_public_version_id) {
    const published = owned.find(
      (version) => version.id === owner.current_public_version_id,
    );
    if (
      published &&
      published.version_kind === 'PUBLIC' &&
      published.status === 'PUBLISHED'
    )
      return published;
    // A stale/invalid Public pointer must not cause a different branch to be
    // selected silently.
    return null;
  }

  // No Active or Public: select the newest RAW only. EDIT and legacy APPROVED
  // versions are not substitutes for a chapter's current source.
  const raws = owned.filter(
    (version) => version.version_kind === 'RAW' && version.status === 'RAW',
  );
  const latestRaw = highestVersion(raws);
  if (latestRaw) return latestRaw;

  // A chapter created in the admin editor or pushed from a Local workspace
  // has only the author's WORKING copy (no RAW/EDIT/PUBLIC branch). Read that
  // exact active pointer, matching the admin record reader.
  if (!owner.current_active_version_id) return null;
  const working = owned.find(
    (version) => version.id === owner.current_active_version_id,
  );
  return working && working.version_kind === 'WORKING' ? working : null;
}

function highestVersion<T extends { version_number?: number }>(
  versions: readonly T[],
): T | null {
  return versions.reduce<T | null>(
    (latest, version) =>
      !latest || (version.version_number ?? -1) > (latest.version_number ?? -1)
        ? version
        : latest,
    null,
  );
}
