import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { applyAuthorProjectionCorrections, groupAuthorProjectionCorrectionsByChapter } from "@engine/lib/chapter-projection-corrections.mjs";

type TimelineRecord = Pick<WorkspaceSyncRecord, "subtype" | "status" | "title" | "syncId"> & Partial<WorkspaceSyncRecord>;

export type CloudChapterProjection = {
  id: string;
  characterId: string;
  characterSourcePath?: string;
  name?: string;
  stateAfterChapter?: Record<string, unknown>;
  relevance?: string;
  reviewStatus?: string;
  correctionRevision?: number;
  sourceHash?: string;
  chapterVersionId?: string;
  evidence?: Array<{ sourceRef?: string; excerptOrRange?: string; sourceHash?: string; chapterVersionId?: string }>;
  stale?: boolean;
};

export type CloudChapterPoint = {
  chapter: number;
  chapterId: string;
  chapterVersionId: string | null;
  timelineSourceVersionId?: string | null;
  timelineSourceHash?: string | null;
  manuscriptSourceHash?: string | null;
  sourceVersionDiffers?: boolean;
  sourceHashDiffers?: boolean;
  title: string;
  sourceStatus: string;
  isCurrent: boolean;
  projectionStatus: "missing" | "current" | "stale" | "failed";
  projections: CloudChapterProjection[];
  unresolvedCharacters: string[];
  unresolvedCorrections: string[];
};

export type CloudTimelineWindowPoint = CloudChapterPoint & {
  manuscriptSyncId: string | null;
};

export type CloudTimelinePage = {
  latestChapter: number;
  points: CloudTimelineWindowPoint[];
  nextBeforeChapter: number | null;
};

export type CloudTimelineProfile = {
  id: string;
  syncId: string;
  title: string;
  sourceRef: string;
};

export type CloudTimelineDetail = {
  point: CloudTimelineWindowPoint | null;
  profiles: CloudTimelineProfile[];
};

function ordinal(record: TimelineRecord): number {
  const direct = Number(record.chapterNumber ?? record.contentJson?.chapterNumber ?? record.contentJson?.chapter ?? 0);
  if (Number.isInteger(direct) && direct > 0) return direct;
  const match = `${record.sourceRef ?? ""} ${record.title}`.match(/(?:chapter|chuong|chương)[-_\s]*(\d+)/iu);
  return Number(match?.[1] ?? 0);
}

function priority(record: TimelineRecord): number {
  return ({ RAW: 1, DRAFT: 2, READY: 3, APPROVED: 4, PUBLISHED: 5 } as Record<string, number>)[record.status.toUpperCase()] ?? 0;
}

export function cloudChapterTimeline(records: readonly TimelineRecord[]): { latestChapter: number; points: CloudChapterPoint[] } {
  const active = records.filter((record) => !record.deleted);
  const profileRecords = active.filter((record) => record.subtype === "CHARACTER_REFERENCE");
  const profileById = new Map(profileRecords.map((profile) => [profile.cloudId ?? profile.syncId, profile]));
  const checkpoint = active.filter((record) => record.subtype === "CHAPTER_STATE_TIMELINE")
    .sort((a, b) => (b.revision ?? 0) - (a.revision ?? 0))[0]?.contentJson;
  const corrections = active.filter((record) => record.subtype === "CHAPTER_PROJECTION_CORRECTIONS")
    .sort((a, b) => (b.revision ?? 0) - (a.revision ?? 0))[0]?.contentJson;
  const correctionsByChapter = groupAuthorProjectionCorrectionsByChapter(corrections
    ? { revisions: Array.isArray(corrections.revisions) ? corrections.revisions : [] } : null);
  const profileIds = new Set(profileRecords.map((profile) => profile.cloudId ?? profile.syncId));
  const profilePaths = new Set(profileRecords.map((profile) => profile.sourceRef).filter(Boolean));
  const checkpointByChapter = new Map(
    (Array.isArray(checkpoint?.chapters) ? checkpoint.chapters : [])
      .filter((row): row is Record<string, unknown> => Boolean(row) && typeof row === "object" && !Array.isArray(row))
      .map((row) => [Number(row.chapter), row]),
  );
  // Local records have no server-side lineage query. Fail closed for planned
  // chapters unless they name an active, matching ARC owner version.
  const validOutlineStatuses = new Set(["ACTIVE", "CURRENT", "READY", "APPROVED", "PUBLISHED"]);
  const currentArcVersions = new Set(
    active
      .filter((record) => record.subtype === "ARC_OUTLINE"
        && validOutlineStatuses.has(record.status.toUpperCase())
        && typeof record.versionId === "string")
      .map((record) => record.versionId as string),
  );
  const currentPlan = (record: TimelineRecord) => {
    if (!validOutlineStatuses.has(record.status.toUpperCase())) return false;
    const declared = [
      record.contentJson?.sourceOutlineVersionId,
      record.contentJson?.outlineVersionId,
    ].filter((id): id is string => typeof id === "string" && id.trim().length > 0);
    return declared.length > 0
      && declared.every((id) => id === declared[0])
      && currentArcVersions.has(declared[0]);
  };
  const written = new Map<number, TimelineRecord>();
  const planned = new Map<number, TimelineRecord>();
  for (const record of active) {
    const chapter = ordinal(record);
    if (!Number.isInteger(chapter) || chapter <= 0) continue;
    if (record.subtype === "CHAPTER" && priority(record)) {
      const previous = written.get(chapter);
      if (!previous || (record.versionNumber ?? 0) > (previous.versionNumber ?? 0)
        || ((record.versionNumber ?? 0) === (previous.versionNumber ?? 0) && priority(record) > priority(previous))) written.set(chapter, record);
    } else if (record.subtype === "CHAPTER_OUTLINE" && currentPlan(record)) {
      planned.set(chapter, record);
    }
  }
  let latestChapter = 0;
  for (const chapter of written.keys()) latestChapter = Math.max(latestChapter, chapter);
  const numbers = [...new Set([...written.keys(), ...planned.keys()])].sort((a, b) => a - b);
  // A removed/replaced manuscript no longer appears in the active record list,
  // but its settled checkpoint can still influence later character states.
  let firstOrphanedChapter = Infinity;
  for (const [chapter, point] of checkpointByChapter) {
    if (Number.isInteger(chapter) && chapter > 0
      && !written.has(chapter) && point.sourceStatus !== "planned") {
      firstOrphanedChapter = Math.min(firstOrphanedChapter, chapter);
    }
  }
  let downstreamStale = false;
  const points = numbers.map((chapter): CloudChapterPoint => {
    if (chapter > firstOrphanedChapter) downstreamStale = true;
    const record = written.get(chapter);
    if (!record) return {
      chapter, chapterId: planned.get(chapter)?.cloudId ?? planned.get(chapter)?.syncId ?? `chapter-${chapter}`,
      chapterVersionId: null, title: planned.get(chapter)?.title ?? `Chapter ${chapter}`,
      sourceStatus: "planned", isCurrent: false, projectionStatus: "missing", projections: [], unresolvedCharacters: [], unresolvedCorrections: [],
    };
    const stored = checkpointByChapter.get(chapter);
    const cloudVersionMatches = Boolean(stored && record.versionId && stored.chapterVersionId === record.versionId
      && (!stored.chapterId || stored.chapterId === (record.cloudId ?? record.syncId)));
    const localSourceMatches = Boolean(stored && !stored.chapterVersionId && typeof stored.sourceHash === "string"
      && stored.sourceHash.length > 0 && stored.sourceHash === record.contentJson?.timelineSourceHash
      && stored.sourceStatus === record.status.toLowerCase()
      && Array.isArray(stored.sourceFiles) && stored.sourceFiles.length === 1
      && stored.sourceFiles[0] === record.sourceRef);
    const sourceMatches = cloudVersionMatches || localSourceMatches;
    const sourceVersionDiffers = Boolean(stored && !sourceMatches);
    const legacyStaleFromManuscriptEdit = sourceVersionDiffers && stored?.invalidatedByAuthorRefresh !== true;
    const storedProjections = (Array.isArray(stored?.projections)
      ? stored.projections.filter((row): row is CloudChapterProjection => Boolean(row) && typeof row === "object" && !Array.isArray(row) && typeof row.id === "string" && typeof row.characterId === "string")
      : []).map((projection) => legacyStaleFromManuscriptEdit ? { ...projection, stale: false } : projection);
    const storedProjectionStale = !legacyStaleFromManuscriptEdit && storedProjections.some((projection) => projection.stale === true);
    const brokenLinks = storedProjections.some((projection) => !profileIds.has(projection.characterId)
      && (!projection.characterSourcePath || !profilePaths.has(projection.characterSourcePath)));
    const applied = applyAuthorProjectionCorrections({
      chapter, sourceHash: String(stored?.sourceHash ?? ""),
      projections: storedProjections.map((projection) => ({ ...projection,
        characterSourcePath: projection.characterSourcePath ?? profileById.get(projection.characterId)?.sourceRef })),
      characters: {}, projectionStatus: legacyStaleFromManuscriptEdit && stored?.projectionStatus === "stale" ? "current" : String(stored?.projectionStatus ?? "missing"),
      document: correctionsByChapter.get(chapter) ?? null,
    });
    const projectionStatus: CloudChapterPoint["projectionStatus"] = !stored ? "missing"
      : brokenLinks || stored.projectionStatus === "failed" ? "failed"
      : downstreamStale || (!legacyStaleFromManuscriptEdit && (storedProjectionStale || applied.projectionStatus === "stale")) ? "stale"
      : applied.projectionStatus === "current" ? "current" : "missing";
    const newlyAppliedCorrection = applied.projections.some((projection, index) =>
      Number(projection.correctionRevision ?? 0) > Number(storedProjections[index]?.correctionRevision ?? 0));
    if (projectionStatus === "stale" || projectionStatus === "failed" || newlyAppliedCorrection) downstreamStale = true;
    return {
      chapter, chapterId: record.cloudId ?? record.syncId, chapterVersionId: record.versionId ?? null,
      timelineSourceVersionId: typeof stored?.chapterVersionId === "string" ? stored.chapterVersionId : null,
      timelineSourceHash: typeof stored?.sourceHash === "string" ? stored.sourceHash : null,
      manuscriptSourceHash: typeof record.contentJson?.timelineSourceHash === "string" ? record.contentJson.timelineSourceHash : null,
      sourceVersionDiffers,
      sourceHashDiffers: Boolean(stored?.sourceHash && record.contentJson?.timelineSourceHash && stored.sourceHash !== record.contentJson.timelineSourceHash),
      title: record.title, sourceStatus: record.status.toLowerCase(), isCurrent: chapter === latestChapter,
      projectionStatus,
      projections: applied.projections.map((projection) => ({ ...projection, stale: projectionStatus !== "current" || projection.stale === true }) as CloudChapterProjection),
      unresolvedCharacters: stored?.invalidatedByAuthorRefresh !== true && Array.isArray(stored?.unresolvedCharacters) ? stored.unresolvedCharacters.filter((name): name is string => typeof name === "string") : [],
      unresolvedCorrections: applied.unresolvedCorrections,
    };
  });
  return { latestChapter, points };
}
