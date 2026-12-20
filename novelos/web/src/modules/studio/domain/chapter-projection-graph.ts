import type { JsonObject, StoryGraphEdge, StoryGraphNode, StoryGraphView } from "@/modules/studio/domain/studio.types";

type Projection = {
  id: string;
  chapterId?: string;
  characterId: string;
  characterSourcePath?: string;
  name?: string;
  stateAfterChapter?: JsonObject;
  relevance?: string;
  changedFields?: string[];
  evidence?: unknown;
  derivedFrom?: string;
  reviewStatus?: string;
  sourceHash?: string;
  chapterVersionId?: string;
  stale?: boolean;
};

type ChapterPoint = {
  chapter: number;
  chapterId?: string;
  chapterVersionId?: string | null;
  sourceHash?: string;
  title?: string;
  sourceStatus?: string;
  projectionStatus?: string;
  projections?: Projection[];
};

type Profile = { id: string; label: string; sourcePath?: string };

type TimelineGeneration = {
  timelineGeneratedAt?: string | null;
  sourceKnowledgeVersion?: string | null;
} | null;

// Spec ACTIVE_TIMELINE_CHARACTER_PROJECTION_CORE_VALUE.md §4: the node payload
// carries the full projection contract (evidence, relevance, changed fields,
// normalized derivedFrom, review status, stale flag) pinned to the timeline
// owner's generation. Mirrors the Local engine helper
// (chapter-state-timeline.mjs) and the Cloud server helper
// (story-world-state-projection.util.ts).
const PROJECTION_DERIVED_FROM: Record<string, string> = {
  "ai-projection": "ai",
  ai: "ai",
  "settled-narrative-snapshot": "settled_narrative_snapshot",
  settled_narrative_snapshot: "settled_narrative_snapshot",
  author: "author",
  "carried-forward": "ai",
  "planned-no-state": "ai",
};

function normalizeProjectionDerivedFrom(value: unknown): string {
  return PROJECTION_DERIVED_FROM[String(value ?? "").trim()] ?? "ai";
}

function normalizeProjectionEvidence(evidence: unknown, sourceHash = ""): Array<Record<string, unknown>> {
  if (!Array.isArray(evidence)) return [];
  return evidence.flatMap((row) => {
    if (row && typeof row === "object" && !Array.isArray(row)) {
      const entry = row as Record<string, unknown>;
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

export function projectChapterTimelineGraph(
  graph: StoryGraphView,
  points: readonly ChapterPoint[],
  profiles: readonly Profile[] = [],
  generation: TimelineGeneration = null,
): StoryGraphView {
  const nodes: StoryGraphNode[] = graph.nodes
    .filter((node) => node.provenance.source !== "chapter-state-timeline")
    .map((node) => ({ ...node, data: node.data && typeof node.data === "object"
      && !Array.isArray(node.data) ? { ...node.data } : node.data }));
  const retainedIds = new Set(nodes.map((node) => node.id));
  const edges: StoryGraphEdge[] = graph.edges.filter((edge) => retainedIds.has(edge.from) && retainedIds.has(edge.to)
    && !edge.kind.startsWith("projection_"));
  const nodeIds = new Set(retainedIds);
  const chapterNodes = new Map<number, string>();

  for (const profile of profiles) {
    const exists = nodes.some((node) => node.kind === "character" && (
      node.data && typeof node.data === "object" && !Array.isArray(node.data) && node.data.profileId === profile.id
      || profile.sourcePath && node.provenance.sourceFile === profile.sourcePath
    ));
    if (exists) continue;
    const id = `profile:${profile.id}`;
    nodes.push({ id, kind: "character", subtype: "character-profile", label: profile.label, status: "current",
      provenance: { source: "chapter-state-timeline", sourceFile: profile.sourcePath ?? null }, data: { profileId: profile.id } });
    nodeIds.add(id);
  }

  for (const point of points) {
    const chapter = Number(point.chapter);
    if (!Number.isInteger(chapter) || chapter <= 0) continue;
    // Version IDs select manuscript content; they do not identify Graph nodes.
    const stableId = `CHAPTER-${String(chapter).padStart(4, "0")}`;
    let chapterNode = nodes.find((node) => node.id === stableId && node.kind === "chapter");
    if (!chapterNode) chapterNode = nodes.find((node) => node.kind === "chapter"
      && !node.id.startsWith("owner:document:")
      && Number((node.data as Record<string, unknown> | null)?.chapter) === chapter);
    if (!chapterNode) {
      const id = stableId;
      chapterNode = { id, kind: "chapter", subtype: "chapter-point", label: point.title || `Chương ${chapter}`,
        status: point.sourceStatus ?? "planned", provenance: { source: "chapter-state-timeline" },
        data: { chapter, chapterId: point.chapterId ?? null, versionId: point.chapterVersionId ?? null } };
      nodes.push(chapterNode);
      nodeIds.add(id);
    }
    const existingData = chapterNode.data && typeof chapterNode.data === "object"
      && !Array.isArray(chapterNode.data) ? chapterNode.data : {};
    chapterNode.data = { ...existingData, chapter,
      ...(point.chapterId ? { documentId: point.chapterId } : {}),
      ...(point.chapterVersionId ? { versionId: point.chapterVersionId } : {}) };
    chapterNodes.set(chapter, chapterNode.id);
    if (point.sourceStatus === "planned") continue;
    for (const projection of point.projections ?? []) {
      if (!projection.id || !projection.characterId) continue;
      const profileNode = nodes.find((node) => node.kind === "character" && (
        projection.characterSourcePath && node.provenance.sourceFile === projection.characterSourcePath
        || node.data && typeof node.data === "object" && !Array.isArray(node.data) && node.data.profileId === projection.characterId
      ));
      const id = `projection:${projection.id}`;
      if (nodeIds.has(id)) continue;
      const stale = projection.stale === true || !["current", "partial"].includes(point.projectionStatus ?? "missing");
      nodes.push({ id, kind: "character-projection", subtype: "chapter-character-state",
        label: projection.name || projection.characterId,
        status: stale
          ? "stale" : profileNode ? (["raw", "edit"].includes(point.sourceStatus ?? "") ? "PROVISIONAL" : "current") : "broken-link",
        provenance: { source: "chapter-state-timeline", chapterId: point.chapterId ?? projection.chapterId ?? null,
          characterId: projection.characterId, sourceFile: projection.characterSourcePath ?? null },
        data: { chapter, characterId: projection.characterId, chapterId: point.chapterId ?? projection.chapterId ?? null,
          chapterVersionId: point.chapterVersionId ?? projection.chapterVersionId ?? null,
          sourceHash: projection.sourceHash ?? point.sourceHash ?? null,
          relevance: projection.relevance ?? "appears",
          stateAfterChapter: projection.stateAfterChapter ?? {},
          changedFields: Array.isArray(projection.changedFields) ? projection.changedFields.filter((value): value is string => typeof value === "string") : [],
          evidence: normalizeProjectionEvidence(projection.evidence, projection.sourceHash ?? point.sourceHash ?? ""),
          derivedFrom: normalizeProjectionDerivedFrom(projection.derivedFrom),
          reviewStatus: projection.reviewStatus ?? "derived",
          stale,
          ...(generation ? { generation } : {}) },
      });
      nodeIds.add(id);
      edges.push({ id: `${id}:chapter`, kind: "projection_at_chapter", from: id, to: chapterNode.id });
      if (profileNode) edges.push({ id: `${id}:character`, kind: "projection_of_character", from: id, to: profileNode.id });
    }
  }

  const orderedChapterIds = [...chapterNodes.entries()].sort(([left], [right]) => left - right).map(([, id]) => id);
  const representedChapterIds = new Set(orderedChapterIds);
  const sequencedEdges = edges.filter((edge) => edge.kind !== "sequence_next" || edge.scope !== "chapter"
    || !representedChapterIds.has(edge.from) || !representedChapterIds.has(edge.to));
  for (let index = 1; index < orderedChapterIds.length; index += 1) {
    const from = orderedChapterIds[index - 1];
    const to = orderedChapterIds[index];
    sequencedEdges.push({ id: `timeline-sequence:chapter:${from}:${to}`, kind: "sequence_next", from, to, scope: "chapter" });
  }

  // next is the chapter linked-list pointer, not a character projection/canon link.
  const nextByChapter = new Map(sequencedEdges.filter((edge) =>
    edge.kind === "sequence_next" && edge.scope === "chapter"
  ).map((edge) => [edge.from, edge.to]));
  for (const node of nodes.filter((row) => row.kind === "chapter"
    && representedChapterIds.has(row.id))) {
    const chapterData = node.data && typeof node.data === "object"
      && !Array.isArray(node.data) ? node.data : {};
    node.data = { ...chapterData, next: nextByChapter.get(node.id) ?? null };
  }

  return {
    ...graph,
    nodes,
    edges: sequencedEdges,
    linkedLists: {
      ...graph.linkedLists,
      chapter: orderedChapterIds.length ? {
        nodeCount: orderedChapterIds.length,
        headIds: orderedChapterIds.slice(0, 1),
        tailIds: orderedChapterIds.slice(-1),
        nodeIds: orderedChapterIds,
      } : graph.linkedLists.chapter,
    },
    counts: { ...graph.counts, nodes: nodes.length, edges: sequencedEdges.length,
      chapterNodes: nodes.filter((node) => node.kind === "chapter").length,
      projectionNodes: nodes.filter((node) => node.kind === "character-projection").length },
  };
}
