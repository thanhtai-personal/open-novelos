import { selectChapterContentSource } from '@server/root/modules/story-workflow/chapter-content-source.policy';
import {
  applyAuthorProjectionCorrections,
  groupAuthorProjectionCorrectionsByChapter,
} from '../../../../engine/lib/chapter-projection-corrections.cjs';

export type TimelineOwner = {
  id: string;
  sync_id: string;
  title: string;
  slug: string;
  document_type: string;
  metadata_json: Record<string, unknown> | null;
  current_active_version_id: string | null;
  current_author_view_version_id?: string | null;
  current_raw_version_id: string | null;
  current_edit_version_id?: string | null;
  current_public_version_id?: string | null;
  current_approved_version_id: string | null;
};

export type TimelineVersion = {
  id: string;
  status: string;
  version_kind: string;
  version_number: number;
  document_id?: string;
  created_by_type?: string;
};

export type TimelineProjection = {
  id: string;
  characterId: string;
  characterSourcePath?: string;
  name?: string;
  stateAfterChapter?: Record<string, unknown>;
  relevance?: string;
  reviewStatus?: string;
  sourceHash?: string;
  chapterVersionId?: string;
  evidence?: Array<{
    sourceRef?: string;
    excerptOrRange?: string;
    sourceHash?: string;
    chapterVersionId?: string;
  }>;
  correctionRevision?: number;
  stale?: boolean;
};

export type TimelinePoint = {
  chapter: number;
  chapterId: string;
  chapterVersionId: string | null;
  /** Version/hash used to build the author-confirmed Timeline, which may differ from Active prose. */
  timelineSourceVersionId?: string | null;
  timelineSourceHash?: string | null;
  manuscriptSourceHash?: string | null;
  sourceVersionDiffers?: boolean;
  sourceHashDiffers?: boolean;
  title: string;
  sourceStatus: string;
  provisional: boolean;
  isCurrent: boolean;
  projectionStatus:
    | 'missing'
    | 'current'
    | 'partial'
    | 'unresolved'
    | 'stale'
    | 'failed';
  projections: TimelineProjection[];
  unresolvedCharacters: string[];
  unresolvedCorrections: string[];
  manuscriptSyncId: string | null;
};

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function timelineCheckpointByChapter(
  checkpoint: Record<string, unknown> | null,
) {
  const rows = Array.isArray(checkpoint?.chapters) ? checkpoint.chapters : [];
  return new Map<number, Record<string, unknown>>(
    rows.flatMap((entry): Array<[number, Record<string, unknown>]> => {
      const row = object(entry);
      const number = Number(row?.chapter);
      return row && Number.isInteger(number) && number > 0
        ? [[number, row]]
        : [];
    }),
  );
}

export function selectTimelineVersion(
  owner: TimelineOwner,
  versions: Map<string, TimelineVersion>,
) {
  // One source-selection authority for CURRENT chapter reads across GraphQL,
  // MCP creative reads and the Cloud timeline. In particular an ACTIVE PUBLIC
  // pointer wins over a newer RAW/EDIT, and an APPROVED legacy pointer is
  // treated by the creative source policy rather than ranked by status.
  if (owner.document_type === 'CHAPTER') {
    const selected = selectChapterContentSource(
      {
        id: owner.id,
        current_author_view_version_id: owner.current_author_view_version_id,
        current_public_version_id: owner.current_public_version_id,
        current_raw_version_id: owner.current_raw_version_id,
        current_active_version_id: owner.current_active_version_id,
        current_approved_version_id: owner.current_approved_version_id,
      },
      [...versions.values()]
        .filter(
          (version) =>
            version.document_id === owner.id ||
            (!version.document_id &&
              [
                owner.current_public_version_id,
                owner.current_edit_version_id,
                owner.current_raw_version_id,
                owner.current_active_version_id,
                owner.current_approved_version_id,
              ].includes(version.id)),
        )
        .map((version) => ({
          ...version,
          document_id: owner.id,
          created_by_type: version.created_by_type ?? '',
        })),
    );
    return selected ? (versions.get(selected.versionId) ?? null) : null;
  }
  // Planned chapter outlines retain their existing owner-selection behavior.
  return (
    (owner.current_active_version_id &&
      versions.get(owner.current_active_version_id)) ||
    (owner.current_approved_version_id &&
      versions.get(owner.current_approved_version_id)) ||
    (owner.current_raw_version_id &&
      versions.get(owner.current_raw_version_id)) ||
    null
  );
}

export function selectTimelineOwner(
  owners: TimelineOwner[],
  versions: Map<string, TimelineVersion>,
) {
  const candidates = owners.flatMap((owner) => {
    const version = selectTimelineVersion(owner, versions);
    if (!version) return [];
    const status =
      version.version_kind === 'RAW'
        ? 'raw'
        : version.version_kind === 'EDIT'
          ? 'edit'
          : typeof owner.metadata_json?.sourceLifecycle === 'string'
            ? owner.metadata_json.sourceLifecycle.toLowerCase()
            : version.status.toLowerCase();
    return [{ owner, version, status }];
  });
  const written = candidates.filter(
    ({ owner }) => owner.document_type === 'CHAPTER',
  );
  const source = written.length
    ? written
    : candidates.filter(
        ({ owner }) => owner.document_type === 'CHAPTER_OUTLINE',
      );
  const rank = (status: string) =>
    (
      ({ raw: 1, draft: 2, ready: 3, approved: 4, published: 5 }) as Record<
        string,
        number
      >
    )[status] ?? 0;
  source.sort(
    (a, b) =>
      b.version.version_number - a.version.version_number ||
      rank(b.status) - rank(a.status) ||
      a.owner.id.localeCompare(b.owner.id),
  );
  return source[0] ?? null;
}

export function timelineFirstInvalidChapter(
  checkpoint: Map<number, Record<string, unknown>>,
  owners: TimelineOwner[],
  versions: Map<string, TimelineVersion>,
): number {
  const byId = new Map(owners.map((owner) => [owner.id, owner]));
  let earliest = Infinity;
  for (const [chapter, point] of checkpoint) {
    if (point.sourceStatus === 'planned') continue;
    const owner =
      typeof point.chapterId === 'string'
        ? byId.get(point.chapterId)
        : undefined;
    const version = owner ? selectTimelineVersion(owner, versions) : null;
    const projections = Array.isArray(point.projections)
      ? point.projections
      : [];
    const sourceVersionDiffers = Boolean(
      version &&
      point.chapterVersionId &&
      point.chapterVersionId !== version.id,
    );
    const invalidatedByAuthorRefresh =
      point.invalidatedByAuthorRefresh === true;
    if (
      !version ||
      !point.chapterVersionId ||
      point.projectionStatus === 'failed' ||
      invalidatedByAuthorRefresh ||
      (!sourceVersionDiffers &&
        (point.projectionStatus !== 'current' ||
          point.hasStaleProjections === true ||
          projections.some((value) => object(value)?.stale === true)))
    ) {
      earliest = Math.min(earliest, chapter);
    }
  }
  return earliest;
}

export function projectTimelinePoint(input: {
  chapter: number;
  owners: TimelineOwner[];
  versions: Map<string, TimelineVersion>;
  latestChapter: number;
  checkpoint: Map<number, Record<string, unknown>>;
  corrections: Record<string, unknown> | null;
  firstInvalidChapter: number;
  includeProjections: boolean;
  profiles?: Array<{ id: string; sourceRef: string }>;
  sourceHash?: string;
}): TimelinePoint | null {
  const {
    chapter,
    owners,
    versions,
    latestChapter,
    checkpoint,
    firstInvalidChapter,
  } = input;
  const current = selectTimelineOwner(owners, versions);
  if (!current) return null;
  const { owner, version, status } = current;
  const planned = owner.document_type === 'CHAPTER_OUTLINE';
  const stored = checkpoint.get(chapter);
  // Stored checkpoints can outlive an owner replacement/reset. Never expose
  // obsolete events or character state under a newly selected chapter source.
  const checkpointMatchesSource =
    !planned &&
    stored?.chapterId === owner.id &&
    typeof stored?.chapterVersionId === 'string' &&
    stored.chapterVersionId.length > 0;
  const timelineSourceVersionId = checkpointMatchesSource
    ? String(stored?.chapterVersionId)
    : null;
  const sourceVersionDiffers = Boolean(
    stored?.chapterVersionId && stored.chapterVersionId !== version.id,
  );
  const legacyStaleFromManuscriptEdit =
    sourceVersionDiffers && stored?.invalidatedByAuthorRefresh !== true;
  const projections = (
    Array.isArray(stored?.projections) ? stored.projections : []
  )
    .filter(
      (row): row is TimelineProjection =>
        Boolean(object(row)) &&
        typeof object(row)?.id === 'string' &&
        typeof object(row)?.characterId === 'string',
    )
    .map((projection) =>
      legacyStaleFromManuscriptEdit
        ? { ...projection, stale: false }
        : projection,
    );
  const correctionGroups = groupAuthorProjectionCorrectionsByChapter(
    input.corrections
      ? {
          revisions: Array.isArray(input.corrections.revisions)
            ? input.corrections.revisions
            : [],
        }
      : null,
  );
  const applied = applyAuthorProjectionCorrections({
    chapter,
    sourceHash: typeof stored?.sourceHash === 'string' ? stored.sourceHash : '',
    projections,
    characters: {},
    projectionStatus:
      legacyStaleFromManuscriptEdit && stored?.projectionStatus === 'stale'
        ? 'current'
        : typeof stored?.projectionStatus === 'string'
          ? stored.projectionStatus
          : 'missing',
    document: correctionGroups.get(chapter) ?? null,
  });
  const brokenLinks = input.profiles
    ? applied.projections.some(
        (projection: TimelineProjection) =>
          !input.profiles!.some(
            (profile) =>
              profile.id === projection.characterId ||
              Boolean(
                projection.characterSourcePath &&
                profile.sourceRef === projection.characterSourcePath,
              ),
          ),
      )
    : false;
  const projectionStatus: TimelinePoint['projectionStatus'] =
    planned || !stored
      ? 'missing'
      : brokenLinks || stored.projectionStatus === 'failed'
        ? 'failed'
        : chapter >= firstInvalidChapter ||
            (!legacyStaleFromManuscriptEdit &&
              (stored.hasStaleProjections === true ||
                projections.some((projection) => projection.stale) ||
                applied.projectionStatus === 'stale'))
          ? 'stale'
          : ['current', 'partial', 'unresolved'].includes(
                applied.projectionStatus,
              )
            ? (applied.projectionStatus as TimelinePoint['projectionStatus'])
            : 'missing';
  return {
    chapter,
    chapterId: owner.id,
    chapterVersionId: planned ? null : version.id,
    timelineSourceVersionId,
    timelineSourceHash:
      typeof stored?.sourceHash === 'string' ? stored.sourceHash : null,
    manuscriptSourceHash: input.sourceHash ?? null,
    sourceVersionDiffers: Boolean(
      timelineSourceVersionId && timelineSourceVersionId !== version.id,
    ),
    sourceHashDiffers: Boolean(
      stored?.sourceHash &&
      input.sourceHash &&
      stored.sourceHash !== input.sourceHash,
    ),
    title: owner.title,
    sourceStatus: planned ? 'planned' : status,
    provisional: !planned && ['RAW', 'EDIT'].includes(version.version_kind),
    isCurrent: !planned && chapter === latestChapter,
    projectionStatus,
    projections:
      input.includeProjections && !planned
        ? applied.projections.map((projection: TimelineProjection) => ({
            ...projection,
            stale:
              projection.stale === true ||
              !['current', 'partial'].includes(projectionStatus),
          }))
        : [],
    unresolvedCharacters:
      checkpointMatchesSource &&
      stored?.invalidatedByAuthorRefresh !== true &&
      Array.isArray(stored?.unresolvedCharacters)
        ? stored.unresolvedCharacters.filter(
            (value): value is string => typeof value === 'string',
          )
        : [],
    unresolvedCorrections:
      input.includeProjections && !planned ? applied.unresolvedCorrections : [],
    manuscriptSyncId: planned ? null : owner.sync_id,
  };
}
