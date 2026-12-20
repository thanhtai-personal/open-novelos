import test from "node:test";
import assert from "node:assert/strict";
import { projectChapterTimelineGraph } from "./chapter-projection-graph.ts";

const graph = {
  schemaVersion: "2.0", generatedAt: null, status: "ACTIVE_DERIVED",
  counts: { nodes: 2, edges: 0, sourceNodes: 1, outlineNodes: 0, chapterNodes: 1, foreshadowNodes: 0, canonLikeNodes: 1, criticalIssues: 0, warnings: 0 },
  coverage: { indexedSourceFiles: 1, sourceNodes: 1, ungraphedSourceFiles: [], pendingSemanticMigrations: [] },
  linkedLists: { outline: [], chapter: { nodeCount: 1, headIds: ["CHAPTER-0002"], tailIds: ["CHAPTER-0002"], nodeIds: ["CHAPTER-0002"] } },
  issues: [],
  nodes: [
    { id: "CHAPTER-0002", kind: "chapter", subtype: "chapter", label: "Chapter 2", status: "written", provenance: {}, data: { chapter: 2 } },
    { id: "SRC--characters--a", kind: "character", subtype: "character", label: "A", status: "current", provenance: { sourceFile: "characters/a.md" }, data: {} },
  ], edges: [],
};

test("projection graph links exactly the relevant character to its chapter and original profile", () => {
  const point = {
    chapter: 2, sourceStatus: "draft", projectionStatus: "current", projections: [{
      id: "chapter-0002::profile-a", chapterId: "chapter-0002", characterId: "profile-a",
      characterSourcePath: "characters/a.md", name: "A", stateAfterChapter: { location: "road" },
    }],
  };
  const once = projectChapterTimelineGraph(graph, [point]);
  const twice = projectChapterTimelineGraph(once, [point]);
  assert.deepEqual(once.nodes, twice.nodes);
  assert.deepEqual(once.edges, twice.edges);
  assert.equal(once.nodes.filter((node) => node.kind === "character-projection").length, 1);
  assert.deepEqual(once.edges.filter((edge) => edge.kind.startsWith("projection_")).map((edge) => [edge.kind, edge.to]), [
    ["projection_at_chapter", "CHAPTER-0002"], ["projection_of_character", "SRC--characters--a"],
  ]);
});

test("timeline overlay connects chapter points in order, including new and planned points", () => {
  const points = [
    { chapter: 1, chapterId: "chapter-0001", sourceStatus: "draft", projections: [] },
    { chapter: 2, chapterId: "chapter-0002", sourceStatus: "draft", projections: [] },
    { chapter: 3, chapterId: "chapter-0003", sourceStatus: "planned", projections: [] },
  ];
  const result = projectChapterTimelineGraph(graph, points);
  assert.deepEqual(result.linkedLists.chapter.nodeIds, [
    "CHAPTER-0001", "CHAPTER-0002", "CHAPTER-0003",
  ]);
  assert.deepEqual(result.edges.filter((edge) => edge.kind === "sequence_next" && edge.scope === "chapter")
    .map((edge) => [edge.from, edge.to]), [
    ["CHAPTER-0001", "CHAPTER-0002"],
    ["CHAPTER-0002", "CHAPTER-0003"],
  ]);
  assert.equal(result.nodes.find((node) => node.id === "CHAPTER-0001").data.next, "CHAPTER-0002");
  assert.equal(result.nodes.find((node) => node.id === "CHAPTER-0002").data.next, "CHAPTER-0003");
  assert.equal(result.nodes.find((node) => node.id === "CHAPTER-0003").data.next, null);
  const again = projectChapterTimelineGraph(result, points);
  assert.deepEqual(result.edges, again.edges);
  assert.deepEqual(result.nodes, again.nodes);
});

test("projection links the current chapter version instead of a different version with the same number", () => {
  const previousVersion = {
    ...graph.nodes[0], id: "cloud-chapter:older", data: { chapter: 2, documentId: "document-2", versionId: "version-old" },
  };
  const input = { ...graph, nodes: [previousVersion, graph.nodes[1]], linkedLists: {
    ...graph.linkedLists, chapter: { nodeCount: 1, headIds: [previousVersion.id], tailIds: [previousVersion.id], nodeIds: [previousVersion.id] },
  } };
  const result = projectChapterTimelineGraph(input, [{
    chapter: 2, chapterId: "document-2", chapterVersionId: "version-current", sourceStatus: "draft",
    projectionStatus: "current", projections: [{ id: "document-2::profile-a", characterId: "profile-a",
      characterSourcePath: "characters/a.md" }],
  }]);
  const link = result.edges.find((edge) => edge.kind === "projection_at_chapter");
  assert.equal(link?.to, "cloud-chapter:older");
  assert.equal(result.nodes.filter((node) => node.kind === "chapter").length, 1);
  assert.equal(result.nodes.find((node) => node.id === link.to)?.data.versionId, "version-current");
});

test("projection node carries the full section 4 payload with normalized fields", () => {
  const result = projectChapterTimelineGraph(graph, [{
    chapter: 2, chapterId: "document-2", chapterVersionId: "raw-version-2",
    sourceStatus: "raw", projectionStatus: "current", sourceHash: "point-hash",
    projections: [{
      id: "document-2::profile-a", characterId: "profile-a",
      characterSourcePath: "characters/a.md", name: "A",
      relevance: "state_changed_off_page", changedFields: ["location", "goal"],
      evidence: ["Tam Sơn bước qua cổng.", { excerptOrRange: "Nàng cúi đầu.", sourceRef: "ch2.md" }],
      derivedFrom: "ai-projection", reviewStatus: "author_confirmed",
      stateAfterChapter: { location: "Túy Vân Sơn", goal: "Gặp sư phụ" },
    }],
  }], [{ id: "profile-a", label: "A", sourcePath: "characters/a.md" }],
  { timelineGeneratedAt: "2026-11-25T00:00:00.000Z", sourceKnowledgeVersion: 106 });
  const projection = result.nodes.find((node) => node.kind === "character-projection");
  assert.equal(projection.status, "PROVISIONAL");
  assert.deepEqual(projection.data, {
    chapter: 2, characterId: "profile-a", chapterId: "document-2",
    chapterVersionId: "raw-version-2", sourceHash: "point-hash",
    relevance: "state_changed_off_page",
    stateAfterChapter: { location: "Túy Vân Sơn", goal: "Gặp sư phụ" },
    changedFields: ["location", "goal"],
    evidence: [
      { sourceHash: "point-hash", excerptOrRange: "Tam Sơn bước qua cổng." },
      { sourceRef: "ch2.md", sourceHash: "point-hash", excerptOrRange: "Nàng cúi đầu." },
    ],
    derivedFrom: "ai", reviewStatus: "author_confirmed", stale: false,
    generation: { timelineGeneratedAt: "2026-11-25T00:00:00.000Z", sourceKnowledgeVersion: 106 },
  });
  assert.equal(result.counts.projectionNodes, 1);
});

test("a stale projection keeps its node with status stale and both edges", () => {
  const result = projectChapterTimelineGraph(graph, [{
    chapter: 2, chapterId: "document-2", chapterVersionId: "raw-version-2",
    sourceStatus: "approved", projectionStatus: "current",
    projections: [{
      id: "document-2::profile-a", characterId: "profile-a",
      characterSourcePath: "characters/a.md", name: "A", stale: true,
      evidence: [{ excerptOrRange: "Cổng khép lại." }],
    }],
  }]);
  const projection = result.nodes.find((node) => node.kind === "character-projection");
  assert.equal(projection.status, "stale");
  assert.equal(projection.data.stale, true);
  assert.equal(result.edges.filter((edge) => edge.from === projection.id).length, 2);
});

test("a projection without a resolvable profile is a broken link with only the chapter edge", () => {
  const result = projectChapterTimelineGraph(graph, [{
    chapter: 2, chapterId: "document-2", chapterVersionId: "raw-version-2",
    sourceStatus: "approved", projectionStatus: "current",
    projections: [{
      id: "document-2::profile-ghost", characterId: "profile-ghost",
      name: "Ghost", evidence: [{ excerptOrRange: "Bóng người thoáng qua." }],
    }],
  }]);
  const projection = result.nodes.find((node) => node.kind === "character-projection");
  assert.equal(projection.status, "broken-link");
  assert.equal(result.edges.filter((edge) => edge.from === projection.id).length, 1);
  assert.equal(result.edges.find((edge) => edge.from === projection.id).kind, "projection_at_chapter");
});

test("a partial RAW projection remains provisional and keeps both graph edges", () => {
  const result = projectChapterTimelineGraph(graph, [{
    chapter: 2, chapterId: "document-2", chapterVersionId: "raw-version-2",
    sourceStatus: "raw", projectionStatus: "partial", projections: [{
      id: "document-2::profile-a", characterId: "profile-a",
      characterSourcePath: "characters/a.md", name: "A",
    }],
  }]);
  const projection = result.nodes.find((node) => node.kind === "character-projection");
  assert.equal(projection.status, "PROVISIONAL");
  assert.equal(projection.data.chapterVersionId, "raw-version-2");
  assert.equal(result.edges.filter((edge) => edge.from === projection.id).length, 2);
});
