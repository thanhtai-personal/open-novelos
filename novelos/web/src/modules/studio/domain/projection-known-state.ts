// Spec ACTIVE_TIMELINE_CHARACTER_PROJECTION_CORE_VALUE.md §6/§7/§9.
// Pure read helpers over Chapter Points. A lookup NEVER creates a projection
// (§9.6): these functions only read the timeline checkpoint that already
// exists and always report where each state came from (source chapter +
// chapter version / source hash), so the UI can never present an old state
// as if it belonged to the chapter being viewed.
//
// Two lists that must never be rendered as one (§7, editor + timeline):
//   - "nhân vật liên quan ở chương này": projections of exactly that chapter.
//   - "trạng thái gần nhất đã biết": the latest usable projection of a
//     character at or before a chapter, which may come from an older chapter
//     and does NOT mean the character is related to the current chapter.
// Identity is always characterId (or the profile source path for Local
// path-hash ids). Names/aliases are never a lookup key (§7).

export type ProjectionEvidenceItem = {
  sourceRef?: string;
  chapterVersionId?: string;
  sourceHash?: string;
  excerptOrRange?: string;
};

export type TimelineProjection = {
  id: string;
  characterId: string;
  name?: string;
  characterSourcePath?: string;
  relevance?: string;
  stateAfterChapter?: Record<string, string | number>;
  changedFields?: string[];
  evidence?: Array<ProjectionEvidenceItem | string>;
  derivedFrom?: string;
  reviewStatus?: string;
  stale?: boolean;
  chapterVersionId?: string;
  sourceHash?: string;
};

export type TimelinePoint = {
  chapter: number;
  title?: string;
  chapterId?: string;
  chapterVersionId?: string | null;
  sourceHash?: string;
  sourceStatus?: string;
  projectionStatus?: string;
  stale?: boolean;
  sourceFiles?: string[];
  projections?: TimelineProjection[];
};

export type KnownStateRow = {
  characterId: string;
  name: string;
  projectionId: string;
  /** Chapter the projection was taken at — the provenance to display. */
  sourceChapter: number;
  sourceChapterTitle?: string;
  chapterVersionId?: string | null;
  sourceHash?: string | null;
  stale: boolean;
  reviewStatus: string;
  derivedFrom: string;
  /** false when the projection is stale or its point is not current/partial:
   * the UI must warn instead of serving it as current state (AT-07). */
  usable: boolean;
  stateAfterChapter: Record<string, string | number>;
  changedFields: string[];
  evidence: ProjectionEvidenceItem[];
};

// Design doc §1: derivedFrom normalizes to the three spec values at
// derivation; the same map is reused here so the UI never shows a raw
// writer value ("ai-projection", "carried-forward", ...) as confidence.
const PROJECTION_DERIVED_FROM: Record<string, string> = {
  "ai-projection": "ai",
  ai: "ai",
  "settled-narrative-snapshot": "settled_narrative_snapshot",
  settled_narrative_snapshot: "settled_narrative_snapshot",
  author: "author",
  "carried-forward": "ai",
  "planned-no-state": "ai",
};

export function normalizeProjectionDerivedFrom(value: unknown): string {
  return PROJECTION_DERIVED_FROM[String(value ?? "").trim()] ?? "ai";
}

export function normalizeProjectionEvidence(
  evidence: TimelineProjection["evidence"],
  sourceHash = "",
): ProjectionEvidenceItem[] {
  if (!Array.isArray(evidence)) return [];
  return evidence.flatMap((row) => {
    if (row && typeof row === "object" && !Array.isArray(row)) {
      const entry = row as ProjectionEvidenceItem;
      return [{
        ...(typeof entry.sourceRef === "string" && entry.sourceRef.trim() ? { sourceRef: entry.sourceRef.trim() } : {}),
        ...(typeof entry.chapterVersionId === "string" && entry.chapterVersionId.trim() ? { chapterVersionId: entry.chapterVersionId.trim() } : {}),
        ...(typeof (entry.sourceHash ?? sourceHash) === "string" && String(entry.sourceHash ?? sourceHash).trim() ? { sourceHash: String(entry.sourceHash ?? sourceHash).trim() } : {}),
        ...(typeof entry.excerptOrRange === "string" && entry.excerptOrRange.trim() ? { excerptOrRange: entry.excerptOrRange.trim() } : {}),
      }];
    }
    const excerpt = String(row ?? "").trim();
    if (!excerpt) return [];
    return [{ ...(sourceHash.trim() ? { sourceHash: sourceHash.trim() } : {}), excerptOrRange: excerpt }];
  });
}

/**
 * Confidence of one projection for display. Order matters: stale always
 * wins (AT-07), then author confirmation, then a settled snapshot, then a
 * provisional manuscript (RAW/EDIT/DRAFT/READY — §2: latest written and
 * latest settled are different pointers), then plain AI-derived.
 */
export function projectionConfidence(
  projection: TimelineProjection,
  point: Pick<TimelinePoint, "sourceStatus" | "projectionStatus">,
): "stale" | "author_confirmed" | "settled_snapshot" | "provisional" | "ai" {
  const stale = projection.stale === true
    || !["current", "partial"].includes(point.projectionStatus ?? "missing");
  if (stale) return "stale";
  if (projection.reviewStatus === "author_confirmed") return "author_confirmed";
  if (normalizeProjectionDerivedFrom(projection.derivedFrom) === "settled_narrative_snapshot") return "settled_snapshot";
  if (["raw", "edit", "draft", "ready"].includes((point.sourceStatus ?? "").toLowerCase())) return "provisional";
  return "ai";
}

function isWrittenPoint(point: TimelinePoint): boolean {
  return Number.isInteger(point.chapter) && point.chapter > 0 && point.sourceStatus !== "planned";
}

function toKnownStateRow(projection: TimelineProjection, point: TimelinePoint): KnownStateRow {
  return {
    characterId: projection.characterId,
    name: projection.name || projection.characterId,
    projectionId: projection.id,
    sourceChapter: point.chapter,
    sourceChapterTitle: point.title,
    chapterVersionId: projection.chapterVersionId ?? point.chapterVersionId ?? null,
    sourceHash: projection.sourceHash ?? point.sourceHash ?? null,
    stale: projection.stale === true || !["current", "partial"].includes(point.projectionStatus ?? "missing"),
    reviewStatus: projection.reviewStatus ?? "derived",
    derivedFrom: normalizeProjectionDerivedFrom(projection.derivedFrom),
    usable: projection.stale !== true && ["current", "partial"].includes(point.projectionStatus ?? "missing"),
    stateAfterChapter: projection.stateAfterChapter ?? {},
    changedFields: Array.isArray(projection.changedFields)
      ? projection.changedFields.filter((value): value is string => typeof value === "string")
      : [],
    evidence: normalizeProjectionEvidence(
      projection.evidence, projection.sourceHash ?? point.sourceHash ?? "",
    ),
  };
}

export type KnownStateQuery = {
  /** Stable profile ids to restrict to. Empty = every character. */
  characterIds?: string[];
  /**
   * Profile source paths (Local: the path a path-hash characterId was
   * derived from). A projection matches when its characterId is listed
   * OR its characterSourcePath is listed — never by name/alias (§7).
   */
  characterSourcePaths?: string[];
};

/**
 * §9.1: the latest projection of each character at or before
 * `targetChapter`. A character with no projection at the target chapter
 * falls back to its latest earlier one (A@2 answers A@1); a chapter the
 * character is not related to never gains a projection from this lookup.
 * Planned points are skipped (no prose projection, §2). Stale rows are
 * still returned — with usable: false — so the UI warns instead of
 * silently serving an older state as current (AT-07).
 */
export function knownStateBeforeChapter(
  points: readonly TimelinePoint[],
  targetChapter: number,
  query: KnownStateQuery = {},
): KnownStateRow[] {
  if (!Number.isInteger(targetChapter) || targetChapter <= 0) return [];
  const ids = new Set((query.characterIds ?? []).filter(Boolean));
  const paths = new Set((query.characterSourcePaths ?? []).filter(Boolean));
  const latest = new Map<string, KnownStateRow>();
  const ordered = [...points]
    .filter((point) => isWrittenPoint(point) && point.chapter <= targetChapter)
    .sort((a, b) => a.chapter - b.chapter);
  for (const point of ordered) {
    for (const projection of point.projections ?? []) {
      if (!projection.id || !projection.characterId) continue;
      if (ids.size > 0 && !ids.has(projection.characterId)
        && !(projection.characterSourcePath && paths.has(projection.characterSourcePath))) continue;
      if (ids.size === 0 && paths.size > 0 && projection.characterSourcePath
        && !paths.has(projection.characterSourcePath)) continue;
      // One current projection per (chapter, character) (AT-03); later
      // chapters overwrite earlier ones, so the map ends at the latest.
      latest.set(projection.characterId, toKnownStateRow(projection, point));
    }
  }
  return [...latest.values()].sort((a, b) => b.sourceChapter - a.sourceChapter
    || a.name.localeCompare(b.name));
}

/** Projections of exactly one chapter. Planned chapters return []. */
export function projectionsOfChapter(
  points: readonly TimelinePoint[],
  chapter: number,
): { point: TimelinePoint | null; projections: TimelineProjection[] } {
  const point = points.find((row) => row.chapter === chapter) ?? null;
  if (!point || !isWrittenPoint(point)) return { point, projections: [] };
  return { point, projections: point.projections ?? [] };
}

export type ChapterCharacterContext = {
  /** Projections of exactly this chapter (characters related HERE). */
  relatedHere: TimelineProjection[];
  /**
   * Latest known state of characters NOT related to this chapter, each
   * from an older chapter. Never merge this into relatedHere: these
   * characters did not appear (or were not state-relevant) in this chapter.
   */
  knownElsewhere: KnownStateRow[];
  point: TimelinePoint | null;
};

/**
 * The two §7 lists for one chapter, kept separate by construction:
 * relatedHere comes from the chapter's own point only; knownElsewhere
 * comes from earlier chapters only and excludes every relatedHere id.
 */
export function splitChapterCharacterContext(
  points: readonly TimelinePoint[],
  chapter: number,
): ChapterCharacterContext {
  const { point, projections } = projectionsOfChapter(points, chapter);
  const relatedHere = projections;
  const relatedIds = new Set(relatedHere.map((row) => row.characterId));
  const knownElsewhere = knownStateBeforeChapter(points, chapter)
    .filter((row) => row.sourceChapter < chapter && !relatedIds.has(row.characterId));
  return { relatedHere, knownElsewhere, point };
}
