import { useMemo, useState } from "react";
import type { JsonObject, ProjectDashboard } from "@/modules/studio/domain/studio.types";

export type ChapterTimelinePoint = {
  chapter: number;
  title?: string;
  outlineNodeIds?: string[];
  sourceStatus?: string;
  isCurrent?: boolean;
  summary?: string;
  // Chapter identity for the §7 "open the exact manuscript version" link:
  // chapterId is the stable chapter document id, chapterVersionId the
  // exact prose version the point's projections were derived from.
  chapterId?: string;
  chapterVersionId?: string | null;
  sourceHash?: string;
  stale?: boolean;
  // Legacy cumulative character rows (§8.5). NOT per-chapter projections:
  // never count or render `characters` as "projections of this chapter".
  characters?: Array<JsonObject & { name?: string }>;
  projections?: Array<JsonObject & {
    name?: string;
    stateAfterChapter?: JsonObject;
    id?: string;
    characterId?: string;
    characterSourcePath?: string;
    relevance?: string;
    changedFields?: string[];
    evidence?: unknown;
    derivedFrom?: string;
    reviewStatus?: string;
    stale?: boolean;
    chapterVersionId?: string;
    sourceHash?: string;
    correctionRevision?: number;
  }>;
  projectionStatus?: string;
  unresolvedCharacters?: string[];
  unresolvedCorrections?: string[];
  sourceFiles?: string[];
  derivedFrom?: string;
};

export function useOutlineChapterTimeline(data: ProjectDashboard) {
  const [outlineId, setOutlineId] = useState("all");
  const [visibleLimit, setVisibleLimit] = useState(40);
  const { chapterTimeline } = data.inspector;
  const { storyGraph } = data;
  const points = chapterTimeline.chapters as unknown as ChapterTimelinePoint[];
  const outlineLabels = useMemo(
    () => new Map(storyGraph.nodes.filter((node) => node.kind === "outline").map((node) => [node.id, node.label])),
    [storyGraph.nodes],
  );
  const outlineIds = useMemo(
    () => [...new Set(points.flatMap((point) => Array.isArray(point.outlineNodeIds) ? point.outlineNodeIds.map(String) : []))],
    [points],
  );
  const matchingPoints = useMemo(() => points.filter((point) => {
    if (outlineId === "all") return true;
    if (outlineId === "__unassigned__") return !point.outlineNodeIds?.length;
    return point.outlineNodeIds?.includes(outlineId);
  }).sort((a, b) => b.chapter - a.chapter), [outlineId, points]);
  const filteredPoints = useMemo(() => matchingPoints.slice(0, visibleLimit), [matchingPoints, visibleLimit]);

  return {
    chapterTimeline,
    outlineId,
    setOutlineId,
    outlineLabels,
    outlineIds,
    filteredPoints,
    hasOlderPoints: matchingPoints.length > visibleLimit,
    showOlderPoints: () => setVisibleLimit((limit) => limit + 40),
  };
}
