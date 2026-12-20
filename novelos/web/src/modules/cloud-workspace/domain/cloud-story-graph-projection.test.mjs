import assert from "node:assert/strict";
import test from "node:test";

import { buildUnifiedCloudStoryGraph, layerTimelineProjectionsOntoPagedCloudGraph } from "./cloud-story-graph-projection.mjs";
import { buildOutlineHierarchyTree } from "../../studio/presentation/utils/outlineHierarchyList.mjs";

function record(overrides = {}) {
  return {
    syncId: "chapter-1",
    recordType: "DOCUMENT",
    subtype: "CHAPTER",
    title: "Chương 1 · Khởi hành",
    sourceRef: "manuscript/ready/chapter-0001.md",
    status: "APPROVED",
    contentMd: "",
    contentJson: { aiWorldDelta: { summary: "Rời sơn môn." } },
    contentHash: "hash-1",
    versionId: "version-1",
    ...overrides,
  };
}

test('current Cloud outline keeps version-bound skill evidence after graph refresh', () => {
  const outline = record({ syncId: 'outline-sync', cloudId: 'outline-id',
    subtype: 'ARC_OUTLINE', title: 'Arc', sourceRef: 'outlines/arc.md',
    versionId: 'working-version', skillProvenanceSourceVersionId: 'proposal-2', contentJson: { resolutionLevel: 2,
      outlineUnits: [{ stableId: 'l2-a', type: 'arc', title: 'Arc A', order: 1 }] } });
  const snapshot = { nodes: [{ id: 'outline:outline-id:l2-a', kind: 'outline',
    status: 'APPROVED', provenance: { source: 'cloud-outline-current',
      documentId: 'outline-id', versionId: 'working-version', contentVersionId: 'proposal-2' },
    data: { stableId: 'l2-a', skillProvenance: [{ skillId: 'skill-a', skillName: 'Skill A',
      skillVersion: 2, usageStage: 'GENERATION', usageStatus: 'LOADED',
      contentVersionId: 'proposal-2' }] } }], edges: [] };
  const graph = buildUnifiedCloudStoryGraph(snapshot, [outline]);
  const unit = graph.nodes.find((node) => node.data?.stableId === 'l2-a');
  assert.equal(unit.provenance.contentVersionId, 'proposal-2');
  assert.equal(unit.data.skillProvenance[0].skillId, 'skill-a');
  const next = buildUnifiedCloudStoryGraph(snapshot, [{ ...outline, versionId: 'working-version-2' }]);
  assert.equal(next.nodes.find((node) => node.data?.stableId === 'l2-a').data.skillProvenance, undefined);
  const edited = buildUnifiedCloudStoryGraph(snapshot, [{ ...outline, skillProvenanceSourceVersionId: null }]);
  assert.equal(edited.nodes.find((node) => node.data?.stableId === 'l2-a').data.skillProvenance, undefined);
});

test("approved chapter-first Cloud records stay in the chapter projection", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record(),
    record({
      syncId: "chapter-2",
      title: "Chương 2 · Qua ải",
      sourceRef: "manuscript/ready/chapter-0002.md",
      contentHash: "hash-2",
      versionId: "version-2",
    }),
  ]);

  assert.ok(graph);
  assert.equal(graph.projectionSource, "CLOUD_CURRENT");
  assert.equal(graph.counts.chapterNodes, 2);
  assert.equal(graph.counts.outlineNodes, 0);
  assert.deepEqual(graph.linkedLists.chapter.nodeIds, [
    "cloud-chapter:chapter-1",
    "cloud-chapter:chapter-2",
  ]);
  assert.equal(graph.nodes.some((node) => node.subtype === "DERIVED_CHAPTER_OUTLINE"), false);
  assert.equal(graph.nodes.some((node) => node.id.startsWith("cloud-outline:")), false);
  assert.equal(graph.edges.some((edge) => edge.role === "retrospective"), false);
  assert.ok(graph.edges.some((edge) => edge.kind === "sequence_next" && edge.scope === "chapter"));
  assert.equal(graph.nodes.find((node) => node.id === "cloud-chapter:chapter-1").data.next, "cloud-chapter:chapter-2");
  assert.equal(graph.nodes.find((node) => node.id === "cloud-chapter:chapter-2").data.next, null);
});

test("draft chapter has one provisional chapter point; pending review does not publish it", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({ status: "DRAFT", cloudId: "chapter-document-1" }),
    record({ syncId: "pending", status: "PENDING_REVIEW" }),
  ]);

  assert.equal(graph.nodes.filter((node) => node.kind === "chapter").length, 1);
  assert.deepEqual(graph.linkedLists.chapter.nodeIds, ["cloud-chapter:chapter-1"]);
  assert.equal(graph.nodes[0].data.chapterContent.documentId, "chapter-document-1");
  assert.equal(graph.nodes[0].data.chapterContent.publicVersionId, null);
  assert.equal(graph.nodes[0].status, "DRAFT");
});

test("active synced resources retain stable identity, type, and GLOBAL or PROJECT scope", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "motif-sync", cloudId: "motif-cloud-id", recordType: "MOTIF",
      subtype: "MYSTERY", title: "Sealed promise", sourceRef: "motifs/sealed-promise.md",
      status: "ACTIVE", contentJson: {
        canonicalId: "motif.sealed-promise", resourceScope: "GLOBAL",
      },
    }),
    record({
      syncId: "idea-sync", cloudId: "idea-cloud-id", recordType: "IDEA",
      subtype: "IDEA", title: "Hidden gate", sourceRef: "ideas/items/hidden-gate.md",
      status: "CONSIDERED", contentJson: { canonicalId: "idea.hidden-gate" },
    }),
    record({
      syncId: "style-sync", cloudId: "style-cloud-id", recordType: "STYLE",
      subtype: "PROSE", title: "Terse prose", sourceRef: "styles/terse.md",
      status: "ACTIVE", contentJson: { resourceScope: "PROJECT" },
    }),
  ]);

  assert.ok(graph.nodes.some((node) => node.id === "owner:motif:motif-cloud-id"
    && node.kind === "motif" && node.provenance.resourceId === "motif-cloud-id"
    && node.data.resourceType === "MOTIF" && node.data.resourceScope === "GLOBAL"));
  assert.ok(graph.nodes.some((node) => node.id === "owner:idea:idea-cloud-id"
    && node.kind === "idea" && node.data.canonicalId === "idea.hidden-gate"));
  assert.ok(graph.nodes.some((node) => node.id === "owner:style:style-cloud-id"
    && node.kind === "style" && node.data.resourceScope === "PROJECT"));
});

test("approved outline references produce typed resource edges to synced motifs", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "motif-sync", cloudId: "motif-cloud-id", recordType: "MOTIF",
      subtype: "MYSTERY", title: "Sealed promise", sourceRef: "motifs/sealed-promise.md",
      status: "ACTIVE", contentJson: { canonicalId: "motif.sealed-promise" },
    }),
    record({
      syncId: "outline-sync", subtype: "ARC_OUTLINE", title: "Arc", status: "APPROVED",
      sourceRef: "outlines/arc.md", contentJson: { outlineUnits: [{
        stableId: "arc-1", type: "arc", title: "Promise returns", order: 1,
        references: [{ type: "MOTIF", id: "owner:motif:motif-cloud-id" }],
      }] },
    }),
  ]);

  assert.ok(graph.edges.some((edge) => edge.kind === "outline_uses_resource"
    && edge.from === "cloud-outline-unit:outline-sync:arc-1"
    && edge.to === "owner:motif:motif-cloud-id"));
});

test("outline character references are appearance edges, not generic canon consultation", () => {
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [{
      id: "owner:entity:hero", kind: "character", subtype: "CHARACTER",
      label: "Hero", status: "APPROVED", provenance: {}, data: {},
    }],
    edges: [],
  }, [record({
    syncId: "outline-character", subtype: "ARC_OUTLINE", status: "APPROVED",
    sourceRef: "outlines/character.md", contentJson: { outlineUnits: [{
      stableId: "arc-character", type: "arc", title: "Hero enters", order: 1,
      references: [{ type: "CHARACTER", id: "owner:entity:hero" }],
    }] },
  })]);

  assert.ok(graph.edges.some((edge) => edge.kind === "outline_character_appears"
    && edge.to === "owner:entity:hero"));
  assert.equal(graph.edges.some((edge) => edge.kind === "outline_links_canon"
    && edge.to === "owner:entity:hero"), false);
});

test("Cloud fills missing chapter graph nodes from the synced current draft list", () => {
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [{ id: "OUTLINE-1", kind: "outline", label: "Approved arc", status: "APPROVED", data: {} }],
    edges: [],
  }, [record({
    syncId: "current-chapter-list",
    recordType: "PROJECT_DATA",
    subtype: "CHAPTER_LIST_DRAFT",
    status: "SYNC_STATE",
    sourceRef: ".novelos/plans/chapter-list/draft.json",
    contentJson: { rows: [
      { chapter: 1, title: "Existing", outlineNodeIds: ["OUTLINE-1"] },
      { chapter: 2, title: "Continue", outlineNodeIds: ["OUTLINE-1"] },
    ] },
  })]);

  assert.ok(graph.nodes.some((node) => node.id === "CHAPTER-0001" && node.kind === "chapter"));
  assert.ok(graph.nodes.some((node) => node.id === "CHAPTER-0002" && node.kind === "chapter"));
  assert.ok(graph.edges.some((edge) => edge.kind === "sequence_next"
    && edge.from === "CHAPTER-0001" && edge.to === "CHAPTER-0002"));
  assert.ok(graph.edges.some((edge) => edge.kind === "chapter_candidate_outline"
    && edge.from === "CHAPTER-0002" && edge.to === "OUTLINE-1"));
});

test("Cloud draft projection keeps existing chapter nodes and does not invent outline links", () => {
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [{ id: "CHAPTER-0001", kind: "chapter", label: "Existing prose", status: "settled", data: { chapter: 1 } }],
    edges: [],
  }, [record({
    syncId: "current-chapter-list",
    recordType: "PROJECT_DATA",
    subtype: "CHAPTER_LIST_DRAFT",
    status: "SYNC_STATE",
    sourceRef: ".novelos/plans/chapter-list/draft.json",
    contentJson: { rows: [
      { chapter: 1, title: "Should not replace existing" },
      { chapter: 2, title: "Missing", outlineNodeIds: ["MISSING-OUTLINE"] },
    ] },
  })]);

  assert.equal(graph.nodes.filter((node) => node.id === "CHAPTER-0001").length, 1);
  assert.equal(graph.nodes.find((node) => node.id === "CHAPTER-0001").label, "Existing prose");
  assert.ok(graph.nodes.some((node) => node.id === "CHAPTER-0002"));
  assert.equal(graph.edges.some((edge) => edge.kind === "chapter_candidate_outline"), false);
});

test("Cloud draft replaces a retired derived chapter that is filtered from the active view", () => {
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [{
      id: "cloud-chapter:old",
      kind: "chapter",
      label: "Old projection",
      status: "APPROVED",
      provenance: { source: "cloud-current-record" },
      data: { chapter: 1 },
    }],
    edges: [],
  }, [record({
    syncId: "current-chapter-list",
    recordType: "PROJECT_DATA",
    subtype: "CHAPTER_LIST_DRAFT",
    status: "SYNC_STATE",
    sourceRef: ".novelos/plans/chapter-list/draft.json",
    contentJson: { rows: [{ chapter: 1, title: "Current draft" }] },
  })]);
  assert.ok(graph.nodes.some((node) => node.id === "CHAPTER-0001"));
  assert.equal(graph.nodes.some((node) => node.id === "cloud-chapter:old"), false);
});

test("a current Cloud chapter map with multiple chapters projects one node per chapter", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [record({
    syncId: "map-1",
    subtype: "CHAPTER_OUTLINE",
    title: "Current chapter map",
    status: "APPROVED",
    contentJson: {
      resolutionLevel: 2,
      chapters: [
        { chapterNumber: 4, title: "Arrival", outlineUnitStableIds: ["arrival"] },
        { chapterNumber: 5, title: "Decision", outlineUnitStableIds: ["decision"] },
      ],
    },
  })]);

  assert.deepEqual(graph.linkedLists.chapter.nodeIds, [
    "cloud-chapter-plan:map-1:4",
    "cloud-chapter-plan:map-1:5",
  ]);
  assert.equal(graph.nodes.filter((node) => node.kind === "chapter").length, 2);
  assert.ok(graph.edges.some((edge) => edge.kind === "sequence_next"
    && edge.from === "cloud-chapter-plan:map-1:4" && edge.to === "cloud-chapter-plan:map-1:5"));
});

test("a single-chapter Cloud map keeps its existing stable graph node ID", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [record({
    syncId: "map-4",
    subtype: "CHAPTER_OUTLINE",
    status: "APPROVED",
    contentJson: { chapters: [{ chapterNumber: 4, title: "Arrival" }] },
  })]);
  assert.deepEqual(graph.linkedLists.chapter.nodeIds, ["cloud-chapter-plan:map-4"]);
  assert.equal(graph.nodes.find((node) => node.id === "cloud-chapter-plan:map-4").data.chapter, 4);
});

test("Cloud projects chapter nodes from an approved Markdown chapter table", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [record({
    syncId: "markdown-map",
    subtype: "CHAPTER_OUTLINE",
    status: "APPROVED",
    contentJson: {},
    contentMd: "| Chương | Tiêu đề |\n| --- | --- |\n| 1 | Mở đầu |\n| 2 | Qua môn |",
  })]);
  assert.deepEqual(graph.linkedLists.chapter.nodeIds, [
    "cloud-chapter-plan:markdown-map:1",
    "cloud-chapter-plan:markdown-map:2",
  ]);
});

test("synced Draft list does not duplicate chapters already represented by the approved Cloud map", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "map-1", subtype: "CHAPTER_OUTLINE", status: "APPROVED",
      contentJson: { chapters: [{ chapterNumber: 1, title: "Opening" }] },
    }),
    record({
      syncId: "current-chapter-list", recordType: "PROJECT_DATA",
      subtype: "CHAPTER_LIST_DRAFT", status: "SYNC_STATE",
      sourceRef: ".novelos/plans/chapter-list/draft.json",
      contentJson: { rows: [
        { chapter: 1, title: "Opening" },
        { chapter: 2, title: "Continue" },
      ] },
    }),
  ]);
  assert.deepEqual(graph.linkedLists.chapter.nodeIds, [
    "cloud-chapter-plan:map-1", "CHAPTER-0002",
  ]);
  assert.equal(graph.nodes.filter((node) => node.kind === "chapter").length, 2);
});

test("synced Draft keeps outline links when a chapter already has a Cloud map node", () => {
  const outlineId = "cloud-outline-unit:outline-1:opening";
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "outline-1", subtype: "ARC_OUTLINE", status: "APPROVED",
      contentJson: { outlineUnits: [{ stableId: "opening", type: "arc", title: "Opening", order: 1 }] },
    }),
    record({
      syncId: "map-1", subtype: "CHAPTER_OUTLINE", status: "APPROVED",
      contentJson: { chapters: [{ chapterNumber: 1, title: "Opening" }] },
    }),
    record({
      syncId: "current-chapter-list", recordType: "PROJECT_DATA",
      subtype: "CHAPTER_LIST_DRAFT", status: "SYNC_STATE",
      sourceRef: ".novelos/plans/chapter-list/draft.json",
      contentJson: { rows: [{ chapter: 1, title: "Opening", outlineNodeIds: [outlineId] }] },
    }),
  ]);

  assert.equal(graph.nodes.filter((node) => node.kind === "chapter").length, 1);
  assert.ok(graph.edges.some((edge) => edge.kind === "chapter_candidate_outline"
    && edge.from === "cloud-chapter-plan:map-1" && edge.to === outlineId));
});

test("Cloud outline hierarchy follows Draft chapter order across separate outline documents", () => {
  const laterId = "cloud-outline-unit:later-outline:later";
  const earlierId = "cloud-outline-unit:earlier-outline:earlier";
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "later-outline", subtype: "ARC_OUTLINE", status: "APPROVED",
      sourceRef: "outlines/a_later.md",
      contentJson: { outlineUnits: [{ stableId: "later", type: "macro", title: "Later", order: 1 }] },
    }),
    record({
      syncId: "earlier-outline", subtype: "ARC_OUTLINE", status: "APPROVED",
      sourceRef: "outlines/z_earlier.md",
      contentJson: { outlineUnits: [{ stableId: "earlier", type: "macro", title: "Earlier", order: 1 }] },
    }),
    record({
      syncId: "chapter-map", subtype: "CHAPTER_OUTLINE", status: "APPROVED",
      contentJson: { chapters: [
        { chapterNumber: 1, title: "First" },
        { chapterNumber: 10, title: "Later" },
      ] },
    }),
    record({
      syncId: "current-chapter-list", recordType: "PROJECT_DATA",
      subtype: "CHAPTER_LIST_DRAFT", status: "SYNC_STATE",
      sourceRef: ".novelos/plans/chapter-list/draft.json",
      contentJson: { rows: [
        { chapter: 1, title: "First", outlineNodeIds: [earlierId] },
        { chapter: 10, title: "Later", outlineNodeIds: [laterId] },
      ] },
    }),
  ]);

  assert.deepEqual(
    buildOutlineHierarchyTree(graph, graph.nodes).map((row) => row.node.id),
    [earlierId, laterId],
  );
});

test("Cloud current projection augments an existing Local-synced snapshot instead of replacing it", () => {
  const snapshot = {
    schemaVersion: "1.0",
    generatedAt: "2026-09-15T00:00:00.000Z",
    status: "ACTIVE",
    counts: {
      nodes: 1,
      edges: 0,
      sourceNodes: 0,
      outlineNodes: 1,
      chapterNodes: 0,
      foreshadowNodes: 0,
      canonLikeNodes: 0,
      criticalIssues: 0,
      warnings: 0,
    },
    coverage: {
      indexedSourceFiles: 0,
      sourceNodes: 0,
      ungraphedSourceFiles: [],
      pendingSemanticMigrations: [],
    },
    linkedLists: {
      outline: [],
      chapter: { nodeCount: 0, headIds: [], tailIds: [], nodeIds: [] },
    },
    issues: [],
    nodes: [{
      id: "local-outline",
      kind: "outline",
      subtype: "ARC_OUTLINE",
      label: "Local arc",
      status: "ACTIVE",
      provenance: {},
      data: {},
    }],
    edges: [],
  };

  const graph = buildUnifiedCloudStoryGraph(snapshot, [record()]);
  assert.ok(graph);
  assert.equal(graph.projectionSource, "SNAPSHOT_PLUS_CLOUD_CURRENT");
  assert.ok(graph.nodes.some((node) => node.id === "local-outline"));
  assert.ok(graph.nodes.some((node) => node.id === "cloud-chapter:chapter-1"));
});

test("unified Cloud outline excludes retired snapshot nodes and retired Cloud records", () => {
  const snapshot = {
    nodes: [
      {
        id: "local-current-outline",
        kind: "outline",
        subtype: "ARC_OUTLINE",
        label: "Khung hiện hành",
        status: "ACTIVE",
        provenance: {},
        data: {},
      },
      {
        id: "cloud-arc-outline:active-arc",
        kind: "outline",
        subtype: "ARC_OUTLINE",
        label: "Tên cũ trong snapshot",
        status: "ACTIVE",
        provenance: {},
        data: {},
      },
      {
        id: "local-deprecated-outline",
        kind: "outline",
        subtype: "ARC_OUTLINE",
        label: "Bug Base — DEPRECATED",
        status: "SUPERSEDED",
        provenance: {},
        data: {},
      },
    ],
    edges: [
      {
        id: "retired-outline-edge",
        kind: "sequence_next",
        from: "local-current-outline",
        to: "local-deprecated-outline",
      },
    ],
    linkedLists: { outline: [], chapter: { nodeIds: [] } },
  };
  const graph = buildUnifiedCloudStoryGraph(snapshot, [
    record({
      syncId: "active-arc",
      subtype: "ARC_OUTLINE",
      title: "Khung Cloud hiện hành",
      sourceRef: "canon/outlines/current.md",
    }),
    record({
      syncId: "deprecated-arc",
      subtype: "ARC_OUTLINE",
      title: "Dàn ý cũ",
      sourceRef: "canon/outlines/old.md",
      status: "DEPRECATED",
    }),
    record({
      syncId: "nested-deprecated-arc",
      subtype: "ARC_OUTLINE",
      title: "Dàn ý cũ trong metadata",
      sourceRef: "canon/outlines/metadata-old.md",
      contentJson: { lifecycleStatus: "SUPERSEDED" },
    }),
  ]);

  const outlineLabels = graph.nodes
    .filter((node) => node.kind === "outline")
    .map((node) => node.label);
  assert.deepEqual(outlineLabels, ["Khung hiện hành", "Khung Cloud hiện hành"]);
  assert.equal(graph.edges.some((edge) => edge.id === "retired-outline-edge"), false);
  assert.equal(graph.counts.outlineNodes, 2);
});

test("Cloud outline semantic units become stable graph nodes and parent/sequence edges", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "outline-current",
      subtype: "ARC_OUTLINE",
      title: "Dàn ý hiện hành",
      sourceRef: "outlines/current.md",
      contentJson: {
        resolutionLevel: 2,
        resolutionName: "major_arcs",
        resolutionPolicyVersion: 2,
        outlineUnits: [
          { stableId: "arc-1", type: "arc", title: "Khởi đầu", order: 1 },
          { stableId: "phase-1", type: "phase", title: "Biến cố", parentId: "arc-1", order: 1 },
          { stableId: "phase-2", type: "phase", title: "Lựa chọn", parentId: "arc-1", order: 2 },
        ],
      },
    }),
  ]);

  assert.deepEqual(
    graph.nodes.filter((node) => node.kind === "outline").map((node) => node.id),
    [
      "cloud-outline-unit:outline-current:arc-1",
      "cloud-outline-unit:outline-current:phase-1",
      "cloud-outline-unit:outline-current:phase-2",
    ],
  );
  assert.ok(graph.edges.some((edge) =>
    edge.kind === "outline_parent" &&
    edge.from === "cloud-outline-unit:outline-current:phase-1" &&
    edge.to === "cloud-outline-unit:outline-current:arc-1",
  ));
  assert.ok(graph.edges.some((edge) =>
    edge.kind === "sequence_next" &&
    edge.scope === "outline" &&
    edge.from === "cloud-outline-unit:outline-current:phase-1" &&
    edge.to === "cloud-outline-unit:outline-current:phase-2",
  ));
  assert.equal(graph.nodes.find((node) => node.id === "cloud-outline-unit:outline-current:arc-1").data.next,
    "cloud-outline-unit:outline-current:phase-1");
  assert.equal(graph.nodes.find((node) => node.id === "cloud-outline-unit:outline-current:phase-2").data.next, null);
  assert.deepEqual(graph.linkedLists.outline.flatMap((list) => list.nodeIds), [
    "cloud-outline-unit:outline-current:arc-1",
    "cloud-outline-unit:outline-current:phase-1",
    "cloud-outline-unit:outline-current:phase-2",
  ]);
  assert.ok(graph.nodes.filter((node) => node.kind === "outline").every((node) =>
    node.data.resolutionLevel === 2 && node.data.resolutionName === "major_arcs",
  ));
});

test("Cloud outline list follows unit order across documents instead of document titles", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "later-outline",
      subtype: "ARC_OUTLINE",
      title: "Alpha document",
      sourceRef: "outlines/later.md",
      contentJson: { outlineUnits: [
        { stableId: "later", type: "arc", title: "Later", order: 2, next: null },
      ] },
    }),
    record({
      syncId: "earlier-outline",
      subtype: "ARC_OUTLINE",
      title: "Zulu document",
      sourceRef: "outlines/earlier.md",
      contentJson: { outlineUnits: [
        { stableId: "earlier", type: "arc", title: "Earlier", order: 1 },
      ] },
    }),
  ]);

  const outlineIds = graph.linkedLists.outline[0].nodeIds;
  assert.equal(graph.nodes.find((node) => node.id === outlineIds[0]).data.next, outlineIds[1]);
  assert.equal(graph.nodes.find((node) => node.id === outlineIds[1]).data.next, null);

  assert.deepEqual(
    buildOutlineHierarchyTree(graph, graph.nodes).map((row) => row.node.data.stableId),
    ["earlier", "later"],
  );
});

test("Cloud outlines with the same local order follow source paths, not titles", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "later-outline",
      subtype: "ARC_OUTLINE",
      title: "Alpha document",
      sourceRef: "outlines/z_later.md",
      contentJson: { outlineUnits: [
        { stableId: "later", type: "arc", title: "Later", order: 1 },
      ] },
    }),
    record({
      syncId: "earlier-outline",
      subtype: "ARC_OUTLINE",
      title: "Zulu document",
      sourceRef: "outlines/a_earlier.md",
      contentJson: { outlineUnits: [
        { stableId: "earlier", type: "arc", title: "Earlier", order: 1 },
      ] },
    }),
  ]);

  assert.deepEqual(
    buildOutlineHierarchyTree(graph, graph.nodes).map((row) => row.node.data.stableId),
    ["earlier", "later"],
  );
});

test("Cloud outline source paths use natural numeric order", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "tenth-outline",
      subtype: "ARC_OUTLINE",
      title: "First alphabetically",
      sourceRef: "outlines/10_tenth.md",
      contentJson: { outlineUnits: [{ stableId: "tenth", type: "arc", title: "Tenth", order: 1 }] },
    }),
    record({
      syncId: "second-outline",
      subtype: "ARC_OUTLINE",
      title: "Last alphabetically",
      sourceRef: "outlines/2_second.md",
      contentJson: { outlineUnits: [{ stableId: "second", type: "arc", title: "Second", order: 1 }] },
    }),
  ]);

  assert.deepEqual(
    buildOutlineHierarchyTree(graph, graph.nodes).map((row) => row.node.data.stableId),
    ["second", "tenth"],
  );
});

test("explicit refinesFrom metadata links semantic outline levels without overloading parentId", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "outline-l1",
      subtype: "ARC_OUTLINE",
      title: "Định hướng lớn",
      contentJson: {
        resolutionLevel: 1,
        outlineUnits: [{ stableId: "l1-a", type: "macro", title: "Mở đầu", order: 1 }],
      },
    }),
    record({
      syncId: "outline-l2",
      subtype: "ARC_OUTLINE",
      title: "Đại arc",
      contentJson: {
        resolutionLevel: 2,
        refinesFrom: { outlineId: "outline-l1", stableId: "l1-a" },
        outlineUnits: [{ stableId: "l2-a1", type: "arc", title: "Qua cửa", order: 1 }],
      },
    }),
  ]);

  assert.ok(graph.edges.some((edge) =>
    edge.kind === "outline_refines_parent" &&
    edge.from === "cloud-outline-unit:outline-l2:l2-a1" &&
    edge.to === "cloud-outline-unit:outline-l1:l1-a",
  ));
  assert.equal(graph.edges.some((edge) => edge.kind === "outline_parent" && edge.to === "cloud-outline-unit:outline-l1:l1-a"), false);
});

test("approved chapters project explicit outlineLineage as realized_by edges", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "outline-l4",
      subtype: "ARC_OUTLINE",
      title: "Nhịp chương",
      contentJson: {
        resolutionLevel: 4,
        outlineUnits: [{ stableId: "l4-beat-a", type: "beat", title: "Qua cửa", order: 1 }],
      },
    }),
    record({
      syncId: "chapter-1",
      subtype: "CHAPTER",
      title: "Chương 1 · Qua cửa",
      sourceRef: "manuscript/ready/chapter-0001.md",
      contentJson: { outlineLineage: { level4: ["l4-beat-a"] } },
    }),
  ]);

  assert.ok(graph.edges.some((edge) =>
    edge.kind === "realized_by" &&
    edge.from === "cloud-outline-unit:outline-l4:l4-beat-a" &&
    edge.to === "cloud-chapter:chapter-1",
  ));
});

test("pending outline review nodes are visible and linked without replacing current authority", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "outline-l1",
      cloudId: "outline-doc-l1",
      subtype: "ARC_OUTLINE",
      title: "Định hướng lớn",
      contentJson: {
        resolutionLevel: 1,
        outlineUnits: [{ stableId: "l1-a", type: "macro", title: "Mở đầu", order: 1 }],
      },
    }),
  ], [
    {
      id: "review-l2",
      status: "PENDING_REVIEW",
      targetId: "outline-doc-l2",
      proposalOutline: {
        resolutionLevel: 2,
        resolutionName: "major_arcs",
        refinesFrom: { outlineId: "outline-doc-l1", stableId: "l1-a" },
        outlineUnits: [{ stableId: "l2-a", type: "arc", title: "Qua cửa", order: 1 }],
      },
    },
  ]);

  const current = graph.nodes.find((node) => node.id === "cloud-outline-unit:outline-l1:l1-a");
  const pending = graph.nodes.find((node) => node.id === "cloud-outline-proposal:review-l2:l2-a");
  assert.equal(current.status, "APPROVED");
  assert.equal(pending.status, "PENDING_REVIEW");
  assert.equal(pending.data.reviewId, "review-l2");
  assert.ok(graph.edges.some((edge) => edge.kind === "outline_refines_parent" && edge.from === pending.id && edge.to === current.id));
});

test("sourceVersionId selects the exact pending parent when active and pending nodes share a stableId", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "outline-l1",
      cloudId: "outline-doc-l1",
      versionId: "active-l1-version",
      subtype: "ARC_OUTLINE",
      title: "Định hướng hiện hành",
      contentJson: {
        resolutionLevel: 1,
        outlineUnits: [{ stableId: "l1-a", type: "macro", title: "Hiện hành", order: 1 }],
      },
    }),
  ], [
    {
      id: "review-l1",
      status: "PENDING_REVIEW",
      targetId: "outline-doc-l1",
      proposalOutline: {
        versionId: "pending-l1-version",
        resolutionLevel: 1,
        resolutionName: "macro_story_direction",
        outlineUnits: [{ stableId: "l1-a", type: "macro", title: "Đề xuất mới", order: 1 }],
      },
    },
    {
      id: "review-l2",
      status: "PENDING_REVIEW",
      targetId: "outline-doc-l2",
      proposalOutline: {
        versionId: "pending-l2-version",
        resolutionLevel: 2,
        resolutionName: "major_arcs",
        refinesFrom: [{ outlineId: "outline-doc-l1", stableId: "l1-a", sourceVersionId: "pending-l1-version" }],
        outlineUnits: [{ stableId: "l2-a", type: "arc", title: "Qua cửa", order: 1 }],
      },
    },
  ]);

  const pendingParent = graph.nodes.find((node) => node.id === "cloud-outline-proposal:review-l1:l1-a");
  const pendingChild = graph.nodes.find((node) => node.id === "cloud-outline-proposal:review-l2:l2-a");
  assert.ok(graph.edges.some((edge) => edge.kind === "outline_refines_parent" && edge.from === pendingChild.id && edge.to === pendingParent.id));
  assert.equal(graph.edges.some((edge) => edge.kind === "outline_refines_parent" && edge.from === pendingChild.id && edge.to === "cloud-outline-unit:outline-l1:l1-a"), false);
});

test("approved parent rebinds a pending child from its former proposal version", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "outline-l1",
      cloudId: "outline-doc-l1",
      versionId: "active-l1-working-version",
      subtype: "ARC_OUTLINE",
      title: "Định hướng đã duyệt",
      contentJson: {
        resolutionLevel: 1,
        outlineUnits: [{ stableId: "l1-a", type: "macro", title: "Mở đầu", order: 1 }],
      },
    }),
  ], [
    {
      id: "review-l2",
      status: "PENDING_REVIEW",
      targetId: "outline-doc-l2",
      proposalOutline: {
        versionId: "pending-l2-version",
        resolutionLevel: 2,
        resolutionName: "major_arcs",
        refinesFrom: [{
          outlineId: "outline-doc-l1",
          stableId: "l1-a",
          sourceVersionId: "formerly-pending-l1-version",
        }],
        outlineUnits: [{ stableId: "l2-a", type: "arc", title: "Qua cửa", order: 1 }],
      },
    },
  ]);

  const currentParent = graph.nodes.find((node) => node.id === "cloud-outline-unit:outline-l1:l1-a");
  const pendingChild = graph.nodes.find((node) => node.id === "cloud-outline-proposal:review-l2:l2-a");
  assert.ok(graph.edges.some((edge) => edge.kind === "outline_refines_parent" && edge.from === pendingChild.id && edge.to === currentParent.id));
});

test("deprecated semantic outline units and chapter outlines are omitted from current graph", () => {
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [
      {
        id: "cloud-outline-unit:outline-with-retired-units:phase-old",
        kind: "outline",
        subtype: "PHASE",
        label: "Hồi deprecated cũ trong snapshot",
        status: "ACTIVE",
        provenance: { source: "cloud-current-record", syncId: "outline-with-retired-units" },
        data: {},
      },
      {
        id: "cloud-chapter-plan:chapter-outline-old",
        kind: "chapter",
        subtype: "CHAPTER_OUTLINE",
        label: "Dàn ý chương cũ trong snapshot",
        status: "ACTIVE",
        provenance: { source: "cloud-current-record", syncId: "chapter-outline-old" },
        data: {},
      },
    ],
    edges: [{
      id: "cloud-sequence:outline:cloud-outline-unit:outline-with-retired-units:arc-live:cloud-outline-unit:outline-with-retired-units:phase-old",
      kind: "sequence_next",
      from: "cloud-outline-unit:outline-with-retired-units:arc-live",
      to: "cloud-outline-unit:outline-with-retired-units:phase-old",
      scope: "outline",
    }],
    linkedLists: { outline: [], chapter: { nodeIds: [] } },
  }, [
    record({
      syncId: "outline-with-retired-units",
      subtype: "ARC_OUTLINE",
      title: "Dàn ý hiện hành",
      contentJson: {
        outlineUnits: [
          { stableId: "arc-live", type: "ARC", title: "Hồi hiện hành", order: 1 },
          { stableId: "phase-old", type: "PHASE", title: "Hồi deprecated", order: 2, status: "DEPRECATED" },
        ],
      },
    }),
    record({
      syncId: "chapter-outline-old",
      subtype: "CHAPTER_OUTLINE",
      title: "Dàn ý chương cũ",
      status: "DEPRECATED",
    }),
  ]);

  assert.deepEqual(
    graph.nodes.filter((node) => node.kind === "outline").map((node) => node.label),
    ["Hồi hiện hành"],
  );
  assert.equal(graph.nodes.some((node) => node.id.includes("phase-old")), false);
  assert.equal(graph.nodes.some((node) => node.id === "cloud-chapter-plan:chapter-outline-old"), false);
  assert.equal(graph.edges.some((edge) => edge.from.includes("phase-old") || edge.to.includes("phase-old")), false);
  assert.deepEqual(graph.linkedLists.outline.flatMap((list) => list.nodeIds), [
    "cloud-outline-unit:outline-with-retired-units:arc-live",
  ]);
});

test("Cloud outline unit references become graph edges only when the target node exists", () => {
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [{
      id: "character:linh",
      kind: "character",
      subtype: "CHARACTER",
      label: "Linh",
      status: "ACTIVE",
      provenance: {},
      data: {},
    }],
    edges: [],
    linkedLists: { outline: [], chapter: { nodeIds: [] } },
  }, [record({
    syncId: "outline-ref",
    subtype: "ARC_OUTLINE",
    title: "Dàn ý",
    contentJson: {
      outlineUnits: [{
        stableId: "arc-1",
        type: "ARC",
        title: "Gặp gỡ",
        order: 1,
        references: [
          { type: "CHARACTER", id: "character:linh" },
          { type: "EVENT", id: "missing-event" },
        ],
      }],
    },
  })]);

  assert.ok(graph.edges.some((edge) =>
    edge.kind === "outline_character_appears" &&
    edge.from === "cloud-outline-unit:outline-ref:arc-1" &&
    edge.to === "character:linh" &&
    edge.scope === "outline" &&
    edge.role === "character",
  ));
  assert.equal(graph.edges.some((edge) => edge.to === "missing-event"), false);
  assert.deepEqual(
    graph.nodes.find((node) => node.id === "cloud-outline-unit:outline-ref:arc-1").data.references,
    [
      { type: "CHARACTER", id: "character:linh" },
      { type: "EVENT", id: "missing-event" },
    ],
  );
});

test("foreshadow primary outline edges migrate to the deepest approved refinement", () => {
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [{
      id: "foreshadow:seed",
      kind: "foreshadow",
      subtype: "foreshadow",
      label: "Dấu hiệu đời Hư",
      status: "INCOMPLETE_UNPAID",
      provenance: {},
      data: {},
    }],
    edges: [],
    linkedLists: { outline: [], chapter: { nodeIds: [] } },
  }, [
    record({
      syncId: "outline-l1",
      cloudId: "outline-doc-l1",
      subtype: "ARC_OUTLINE",
      title: "L1",
      contentJson: {
        resolutionLevel: 1,
        outlineUnits: [{
          stableId: "l1-shadow",
          type: "macro",
          title: "Bóng Hư",
          order: 1,
          references: [{ type: "FORESHADOW_PLACEMENT", id: "foreshadow:seed" }],
        }],
      },
    }),
    record({
      syncId: "outline-l2",
      cloudId: "outline-doc-l2",
      subtype: "ARC_OUTLINE",
      title: "L2",
      contentJson: {
        resolutionLevel: 2,
        refinesFrom: [{ outlineId: "outline-doc-l1", stableId: "l1-shadow", resolutionLevel: 1 }],
        outlineUnits: [{
          stableId: "l2-hu-life",
          type: "arc",
          title: "Một đời Hư",
          order: 1,
          references: [{ type: "FORESHADOW_PLACEMENT", id: "foreshadow:seed" }],
        }],
      },
    }),
  ]);

  assert.ok(graph.edges.some((edge) =>
    edge.kind === "foreshadow_outline_placement" &&
    edge.from === "foreshadow:seed" &&
    edge.to === "cloud-outline-unit:outline-l2:l2-hu-life",
  ));
  assert.equal(graph.edges.some((edge) =>
    edge.kind === "foreshadow_outline_placement" &&
    edge.to === "cloud-outline-unit:outline-l1:l1-shadow",
  ), false);
});

test("a pending deeper outline shows its foreshadow reference without replacing the current primary edge", () => {
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [{
      id: "foreshadow:seed",
      kind: "foreshadow",
      subtype: "foreshadow",
      label: "Dấu hiệu đời Hư",
      status: "INCOMPLETE_UNPAID",
      provenance: {},
      data: {},
    }],
    edges: [],
    linkedLists: { outline: [], chapter: { nodeIds: [] } },
  }, [
    record({
      syncId: "outline-l1",
      cloudId: "outline-doc-l1",
      subtype: "ARC_OUTLINE",
      title: "L1",
      contentJson: {
        resolutionLevel: 1,
        outlineUnits: [{
          stableId: "l1-shadow",
          type: "macro",
          title: "Bóng Hư",
          order: 1,
          references: [{ type: "FORESHADOW_PLACEMENT", id: "foreshadow:seed" }],
        }],
      },
    }),
  ], [{
    id: "review-l2-foreshadow",
    status: "PENDING_REVIEW",
    targetId: "outline-doc-l2",
    proposalOutline: {
      versionId: "pending-l2-version",
      resolutionLevel: 2,
      refinesFrom: [{ outlineId: "outline-doc-l1", stableId: "l1-shadow", resolutionLevel: 1 }],
      outlineUnits: [{
        stableId: "l2-hu-life",
        type: "arc",
        title: "Một đời Hư",
        order: 1,
        references: [{ type: "FORESHADOW_PLACEMENT", id: "foreshadow:seed" }],
      }],
    },
  }]);

  assert.ok(graph.edges.some((edge) =>
    edge.kind === "foreshadow_outline_placement" &&
    edge.from === "foreshadow:seed" &&
    edge.to === "cloud-outline-unit:outline-l1:l1-shadow",
  ));
  assert.ok(graph.edges.some((edge) =>
    edge.kind === "references" &&
    edge.from === "cloud-outline-proposal:review-l2-foreshadow:l2-hu-life" &&
    edge.to === "foreshadow:seed" &&
    edge.role === "FORESHADOW_PLACEMENT",
  ));
});

test("legacy Markdown-only ARC_OUTLINE is flagged as needing semantic structure", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "legacy-outline",
      subtype: "ARC_OUTLINE",
      title: "Legacy outline",
      sourceRef: "outlines/legacy.md",
      contentJson: null,
    }),
  ]);

  const [node] = graph.nodes.filter((candidate) => candidate.kind === "outline");
  assert.equal(node.subtype, "ARC_OUTLINE_UNSTRUCTURED");
  assert.equal(node.status, "NEEDS_STRUCTURE");
  assert.equal(node.data.requiresStructure, true);
});

test("ARC_OUTLINE with malformed structured units is also flagged for repair", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "malformed-outline",
      subtype: "ARC_OUTLINE",
      title: "Malformed outline",
      sourceRef: "outlines/malformed.md",
      contentJson: { outlineUnits: [{ stableId: "", type: "ARC", title: "A", order: 0 }] },
    }),
  ]);

  const [node] = graph.nodes.filter((candidate) => candidate.kind === "outline");
  assert.equal(node.subtype, "ARC_OUTLINE_UNSTRUCTURED");
  assert.equal(node.status, "NEEDS_STRUCTURE");
  assert.equal(node.data.requiresStructure, true);
  assert.match(node.data.structureIssue, /stableId/u);
});

test("retains rejected and superseded outline proposals for lifecycle filtering", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [], [
    {
      id: "review-rejected",
      status: "REJECTED",
      targetId: "outline-rejected",
      proposalOutline: {
        versionId: "rejected-version",
        versionStatus: "REJECTED",
        resolutionLevel: 1,
        outlineUnits: [{ stableId: "rejected-root", title: "Rejected", order: 1 }],
      },
    },
    {
      id: "review-superseded",
      status: "SUPERSEDED",
      targetId: "outline-superseded",
      proposalOutline: {
        versionId: "superseded-version",
        versionStatus: "SUPERSEDED",
        resolutionLevel: 1,
        outlineUnits: [{ stableId: "superseded-root", title: "Superseded", order: 1 }],
      },
    },
  ]);

  assert.equal(graph.nodes.find((node) => node.id === "cloud-outline-proposal:review-rejected:rejected-root").status, "REJECTED");
  assert.equal(graph.nodes.find((node) => node.id === "cloud-outline-proposal:review-superseded:superseded-root").status, "SUPERSEDED");
});


test("stale outline reviews are omitted from the Cloud outline projection", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [], [
    {
      id: "review-stale",
      status: "STALE",
      targetId: "outline-stale",
      proposalOutline: {
        versionId: "stale-version",
        versionStatus: "STALE",
        resolutionLevel: 1,
        outlineUnits: [{ stableId: "stale-root", title: "Stale", order: 1 }],
      },
    },
  ]);

  assert.equal(graph, null);
});

test("active graph omits stale and deleted outlines and their links", () => {
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [
      { id: "current", kind: "outline", status: "ACTIVE", provenance: {}, data: {} },
      { id: "stale", kind: "outline", status: "STALE", provenance: {}, data: {} },
      { id: "deleted", kind: "outline", status: "DELETED", provenance: {}, data: {} },
      { id: "deleted-flag", kind: "outline", status: "ACTIVE", provenance: {}, data: { deleted: true } },
      { id: "stale-chapter", kind: "chapter", status: "STALE", provenance: {}, data: {} },
      { id: "deleted-thread", kind: "foreshadow", status: "DELETED", provenance: {}, data: {} },
    ],
    edges: [
      { id: "stale-link", kind: "outline_parent", from: "stale", to: "current" },
      { id: "deleted-link", kind: "outline_parent", from: "deleted", to: "current" },
      { id: "deleted-flag-link", kind: "outline_parent", from: "deleted-flag", to: "current" },
    ],
    linkedLists: { outline: [], chapter: { nodeIds: [] } },
  }, [], [{
    id: "stale-version-review",
    status: "PENDING_REVIEW",
    targetId: "outline-review",
    proposalOutline: {
      versionId: "stale-version",
      versionStatus: "STALE",
      resolutionLevel: 1,
      outlineUnits: [{ stableId: "stale-unit", title: "Stale proposal", order: 1 }],
    },
  }, {
    id: "deleted-unit-review",
    status: "PENDING_REVIEW",
    targetId: "outline-review",
    proposalOutline: {
      versionId: "pending-version",
      versionStatus: "PENDING_REVIEW",
      resolutionLevel: 1,
      outlineUnits: [{ stableId: "deleted-unit", title: "Deleted proposal unit", order: 2, deleted: true }],
    },
  }]);

  assert.deepEqual(graph.nodes.map((node) => node.id), ["current"]);
  assert.deepEqual(graph.edges, []);
});

test("approved outline versions preserve their cross-level lineage after the owner pointer advances", () => {
  const targetId = "outline-owner";
  const activeVersionId = "active-owner-version";
  const graph = buildUnifiedCloudStoryGraph(null, [record({
    syncId: "outline-current",
    cloudId: targetId,
    subtype: "ARC_OUTLINE",
    contentJson: {
      resolutionLevel: 3,
      outlineUnits: [{ stableId: "current-l3", type: "arc", title: "Current L3", order: 1 }],
    },
  })], [
    {
      id: "review-l1-approved",
      status: "APPROVED",
      targetId,
      proposalOutline: {
        versionId: "approved-l1-version",
        versionStatus: "APPROVED",
        resolutionLevel: 1,
        outlineUnits: [{ stableId: "l1-root", title: "L1", order: 1 }],
      },
    },
    {
      id: "review-l2-approved",
      status: "APPROVED",
      targetId,
      proposalOutline: {
        versionId: "approved-l2-version",
        versionStatus: "APPROVED",
        resolutionLevel: 2,
        refinesFrom: [{
          outlineId: targetId,
          stableId: "l1-root",
          resolutionLevel: 1,
          sourceVersionId: activeVersionId,
        }],
        outlineUnits: [{ stableId: "l2-child", type: "arc", title: "L2", order: 1 }],
      },
    },
  ]);

  const parentId = "cloud-outline-approved:review-l1-approved:l1-root";
  const childId = "cloud-outline-approved:review-l2-approved:l2-child";
  assert.equal(graph.nodes.find((node) => node.id === parentId).status, "APPROVED");
  assert.equal(graph.nodes.find((node) => node.id === childId).data.resolutionLevel, 2);
  assert.ok(graph.edges.some((edge) =>
    edge.kind === "outline_refines_parent" && edge.from === childId && edge.to === parentId,
  ));
});

test("approved lineage reuses an equivalent active outline node instead of duplicating it", () => {
  const targetId = "outline-owner";
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "active-l2",
      cloudId: targetId,
      subtype: "ARC_OUTLINE",
      title: "Active L2",
      contentJson: {
        resolutionLevel: 2,
        refinesFrom: [{ outlineId: targetId, stableId: "l1-root", resolutionLevel: 1 }],
        outlineUnits: [{ stableId: "l2-child", type: "arc", title: "L2", order: 1 }],
      },
    }),
  ], [
    {
      id: "review-l1-approved",
      status: "APPROVED",
      targetId,
      proposalOutline: {
        versionId: "approved-l1-version",
        versionStatus: "APPROVED",
        resolutionLevel: 1,
        outlineUnits: [{ stableId: "l1-root", title: "L1", order: 1 }],
      },
    },
    {
      id: "review-l2-approved",
      status: "APPROVED",
      targetId,
      proposalOutline: {
        versionId: "approved-l2-version",
        versionStatus: "APPROVED",
        resolutionLevel: 2,
        refinesFrom: [{ outlineId: targetId, stableId: "l1-root", resolutionLevel: 1 }],
        outlineUnits: [{ stableId: "l2-child", title: "L2", order: 1 }],
      },
    },
  ]);

  const equivalentL2 = graph.nodes.filter((node) =>
    node.kind === "outline" && node.data?.stableId === "l2-child" && node.data?.resolutionLevel === 2,
  );
  assert.deepEqual(equivalentL2.map((node) => node.id), ["cloud-outline-unit:active-l2:l2-child"]);
  assert.ok(graph.edges.some((edge) =>
    edge.kind === "outline_refines_parent" &&
    edge.from === "cloud-outline-unit:active-l2:l2-child" &&
    edge.to === "cloud-outline-approved:review-l1-approved:l1-root",
  ));
});

test("three approved L2 reviews of the same owner/stableId produce one node under Đời hư quỷ long", () => {
  const parentStableId = "l1-doi-hu-quy-long";
  const childStableId = "l2-van-de-1";
  const l1 = record({
    syncId: "l1-sync", cloudId: "l1-doc", subtype: "ARC_OUTLINE",
    title: "Đời hư quỷ long", sourceRef: "outlines/l1.md",
    contentJson: { resolutionLevel: 1, outlineUnits: [
      { stableId: parentStableId, type: "arc", title: "Đời hư quỷ long", order: 1 },
    ] },
  });
  // This owner advanced to L3, but its APPROVED L2 lineage is still necessary.
  const l2Owner = record({
    syncId: "l2-sync", cloudId: "l2-doc", subtype: "ARC_OUTLINE",
    title: "Current L3", sourceRef: "outlines/l3.md",
    contentJson: { resolutionLevel: 3, outlineUnits: [
      { stableId: "current-l3", type: "arc", title: "Current L3", order: 1 },
    ] },
  });
  const approved = [1, 2, 3].map((n) => ({
    id: `approved-l2-review-${n}`, status: "APPROVED", targetId: "l2-doc",
    reviewedAt: `2026-10-${String(n).padStart(2, "0")}T10:00:00Z`,
    proposalOutline: {
      versionId: `approved-l2-version-${n}`, versionStatus: "APPROVED",
      resolutionLevel: 2, refinesFrom: [{
        outlineId: "l1-doc", stableId: parentStableId, resolutionLevel: 1,
      }],
      outlineUnits: [{
        stableId: childStableId, type: "arc",
        title: `L2 revised ${n}`, order: 1,
      }],
    },
  }));
  const graph = buildUnifiedCloudStoryGraph(null, [l1, l2Owner], approved);
  const matching = graph.nodes.filter((node) => node.kind === "outline"
    && node.data?.targetDocumentId === "l2-doc"
    && node.data?.stableId === childStableId && node.data?.resolutionLevel === 2);
  assert.equal(matching.length, 1);
  assert.equal(matching[0].label, "L2 revised 3");
  assert.equal(graph.edges.filter((edge) => edge.kind === "outline_refines_parent"
    && edge.from === matching[0].id && edge.to === `cloud-outline-unit:l1-sync:${parentStableId}`).length, 1);
  const tree = buildOutlineHierarchyTree(graph, graph.nodes.filter((n) => n.kind === "outline"));
  assert.equal(tree.find((row) => row.node.id === `cloud-outline-unit:l1-sync:${parentStableId}`)
    ?.children.filter((row) => row.node.id === matching[0].id).length, 1);
});

test("approved duplicate projection aliases the old snapshot and its edges, but never merges another owner", () => {
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [
      { id: "outline:owner-l2:shared", kind: "outline", subtype: "arc",
        label: "Canonical L2", status: "APPROVED",
        provenance: { source: "cloud-outline-current", documentId: "owner-l2" },
        data: { documentId: "owner-l2", stableId: "shared", resolutionLevel: 2 } },
      { id: "manual-unrelated", kind: "outline", subtype: "arc",
        label: "Independent outline", status: "APPROVED",
        provenance: { source: "manual" },
        data: { stableId: "shared", resolutionLevel: 2 } },
      { id: "owner:document:canon", kind: "canon", subtype: "CANON",
        label: "Canon", status: "APPROVED", data: {} },
    ],
    edges: [{ id: "snap-canon", kind: "outline_links_canon",
      from: "outline:owner-l2:shared", to: "owner:document:canon", scope: "outline" }],
  }, [record({
    syncId: "l2-sync", cloudId: "owner-l2", subtype: "ARC_OUTLINE",
    contentJson: { resolutionLevel: 3, outlineUnits: [
      { stableId: "new-l3", title: "New level", type: "arc", order: 1 },
    ] },
  })], [
    { id: "review-one", status: "APPROVED", targetId: "owner-l2",
      proposalOutline: { versionId: "v1", versionStatus: "APPROVED",
        resolutionLevel: 2, outlineUnits: [
          { stableId: "shared", title: "Canonical L2", order: 1 },
        ] } },
    { id: "review-two", status: "APPROVED", targetId: "owner-l2",
      proposalOutline: { versionId: "v2", versionStatus: "APPROVED",
        resolutionLevel: 2, outlineUnits: [
          { stableId: "shared", title: "Canonical L2", order: 1 },
        ] } },
  ]);
  assert.equal(graph.nodes.filter((n) => n.kind === "outline"
    && n.data?.stableId === "shared").length, 2);
  assert.equal(graph.nodes.some((n) => n.id === "manual-unrelated"), true);
  assert.equal(graph.nodes.filter((n) => n.kind === "outline"
    && n.id.startsWith("cloud-outline-approved:")).length, 0);
  assert.ok(graph.edges.some((e) => e.kind === "outline_links_canon"
    && e.from === "outline:owner-l2:shared" && e.to === "owner:document:canon"));
});

test("adaptive L6 to L7 refinement edges remain visible in the Cloud graph", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "outline-l6",
      cloudId: "outline-doc-l6",
      subtype: "ARC_OUTLINE",
      title: "Tinh luyện L6",
      contentJson: {
        resolutionLevel: 6,
        outlineUnits: [{ stableId: "l6-a", type: "refinement", title: "L6", order: 1 }],
      },
    }),
    record({
      syncId: "outline-l7",
      cloudId: "outline-doc-l7",
      subtype: "ARC_OUTLINE",
      title: "Tinh luyện L7",
      contentJson: {
        resolutionLevel: 7,
        refinesFrom: [{ outlineId: "outline-doc-l6", stableId: "l6-a", resolutionLevel: 6 }],
        outlineUnits: [{ stableId: "l7-a", type: "refinement", title: "L7", order: 1 }],
      },
    }),
  ]);

  assert.ok(graph.edges.some((edge) =>
    edge.kind === "outline_refines_parent" &&
    edge.from === "cloud-outline-unit:outline-l7:l7-a" &&
    edge.to === "cloud-outline-unit:outline-l6:l6-a",
  ));
});

test("approved chapters can realize level7 outline lineage", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "outline-l7",
      subtype: "ARC_OUTLINE",
      title: "Tinh luyện cuối",
      contentJson: {
        resolutionLevel: 7,
        outlineUnits: [{ stableId: "l7-chapter-a", type: "chapter-map", title: "Chương", order: 1 }],
      },
    }),
    record({
      syncId: "chapter-7",
      subtype: "CHAPTER",
      title: "Chương thử",
      contentJson: { outlineLineage: { level7: ["l7-chapter-a"] } },
    }),
  ]);

  assert.ok(graph.edges.some((edge) =>
    edge.kind === "realized_by" &&
    edge.from === "cloud-outline-unit:outline-l7:l7-chapter-a",
  ));
});

test("approved character references become typed appearance graph edges", () => {
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [{
      id: "SRC--characters--hero", kind: "character", subtype: "character",
      label: "Hero", status: "CURRENT", provenance: { sourceFile: "characters/hero.md" }, data: {},
    }],
    edges: [],
  }, [record({
    syncId: "outline-linked",
    cloudId: "outline-linked-owner",
    subtype: "ARC_OUTLINE",
    title: "Linked outline",
    contentJson: {
      resolutionLevel: 1,
      outlineUnits: [{
        stableId: "l1-linked", type: "milestone", title: "Cross the gate", order: 1,
        references: [{
          type: "CHARACTER", id: "SRC--characters--hero", graphNodeId: "SRC--characters--hero",
          ownerId: "hero-owner", ownerSourcePath: "characters/hero.md",
        }],
      }],
    },
  })]);

  assert.ok(graph.edges.some((edge) =>
    edge.kind === "outline_character_appears" &&
    edge.from === "cloud-outline-unit:outline-linked:l1-linked" &&
    edge.to === "SRC--characters--hero" &&
    edge.role === "character",
  ));
});


test("soft-deleted outlines disappear from snapshot and approved review projection", () => {
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [
      {
        id: "cloud-outline-unit:deleted-sync:old",
        kind: "outline",
        subtype: "arc",
        label: "Deleted source outline",
        status: "APPROVED_TO_SOURCE",
        provenance: { documentId: "deleted-document", syncId: "deleted-sync" },
        data: {},
      },
      {
        id: "manual-outline",
        kind: "outline",
        subtype: "arc",
        label: "Unowned manual outline",
        status: "ACTIVE",
        provenance: {},
        data: {},
      },
    ],
    edges: [{
      id: "old-parent-edge",
      kind: "outline_parent",
      from: "cloud-outline-unit:deleted-sync:old",
      to: "manual-outline",
    }],
    linkedLists: {
      outline: [{ nodeIds: ["cloud-outline-unit:deleted-sync:old"], nodeCount: 1 }],
      chapter: { nodeIds: [] },
    },
  }, [], [{
    id: "historical-approved-review",
    targetId: "deleted-document",
    status: "APPROVED",
    proposalOutline: {
      versionId: "old-version",
      versionStatus: "APPROVED",
      resolutionLevel: 1,
      outlineUnits: [{ stableId: "old", title: "Archived storyline", order: 1 }],
    },
  }]);

  assert.deepEqual(graph.nodes.filter((node) => node.kind === "outline").map((node) => node.id), ["manual-outline"]);
  assert.equal(graph.edges.some((edge) => edge.id === "old-parent-edge"), false);
  assert.equal(graph.counts.outlineNodes, 1);
  assert.deepEqual(graph.linkedLists.outline, []);
});

test("an all-deleted Cloud outline project stays empty despite approved review history", () => {
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [{
      id: "cloud-outline-unit:deleted-sync:old",
      kind: "outline",
      status: "APPROVED_TO_SOURCE",
      provenance: { documentId: "deleted-document" },
      data: {},
    }],
    edges: [],
  }, [], [{
    id: "historical-approved-review",
    targetId: "deleted-document",
    status: "APPROVED",
    proposalOutline: {
      versionStatus: "APPROVED",
      resolutionLevel: 1,
      outlineUnits: [{ stableId: "old", title: "Old branch", order: 1 }],
    },
  }]);
  assert.equal(graph.counts.outlineNodes, 0);
  assert.equal(graph.nodes.some((node) => node.kind === "outline"), false);
});

test("current Cloud outlines are not hidden when unrelated owners were deleted", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [record({
    syncId: "current-sync",
    cloudId: "current-document",
    subtype: "ARC_OUTLINE",
    contentJson: { resolutionLevel: 1, outlineUnits: [{
      stableId: "current", title: "Current", type: "arc", order: 1,
    }] },
  })], [{
    id: "deleted-review",
    targetId: "deleted-document",
    status: "APPROVED",
    proposalOutline: {
      versionStatus: "APPROVED",
      resolutionLevel: 1,
      outlineUnits: [{ stableId: "old", title: "Old", order: 1 }],
    },
  }]);
  assert.deepEqual(graph.nodes.filter((node) => node.kind === "outline").map((node) => node.id), [
    "cloud-outline-unit:current-sync:current",
  ]);
});


test("approved historical manuscripts remain accessible but are not a current chapter plan", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({ syncId: "old-1", subtype: "CHAPTER", status: "APPROVED" }),
    record({ syncId: "old-2", subtype: "CHAPTER", status: "APPROVED",
      sourceRef: "manuscript/drafts/chapter-002.md" }),
  ]);
  assert.equal(graph.nodes.filter((node) => node.kind === "chapter").length, 2);
  assert.deepEqual(graph.linkedLists.chapterPlan.nodeIds, []);
  assert.equal(graph.linkedLists.chapterPlan.nodeCount, 0);
});

test("outdated chapter-list draft linked exclusively to deleted Cloud outlines is not current", () => {
  const graph = buildUnifiedCloudStoryGraph({ nodes: [], edges: [] }, [
    record({ syncId: "old-manuscript", subtype: "CHAPTER", status: "APPROVED" }),
    record({
      syncId: "old-chapter-list",
      recordType: "PROJECT_DATA",
      subtype: "CHAPTER_LIST_DRAFT",
      status: "SYNC_STATE",
      sourceRef: ".novelos/plans/chapter-list/draft.json",
      contentJson: {
        rows: [
          { chapter: 1, title: "Old scene", outlineNodeIds: ["cloud-outline-unit:deleted-owner:OLD"] },
          { chapter: 2, title: "Old sequel", outlineNodeIds: ["cloud-outline-unit:deleted-owner:OLD-2"] },
        ],
      },
    }),
  ]);
  assert.equal(graph.linkedLists.chapterPlan.nodeCount, 0);
  assert.deepEqual(graph.linkedLists.chapterPlan.nodeIds, []);
  assert.ok(graph.nodes.some((node) => node.id === "cloud-chapter:old-manuscript"));
  assert.equal(graph.nodes.some((node) => node.id === "CHAPTER-0002"), false);
});

test("current plan with a valid Cloud outline anchor retains its linked chapter", () => {
  const outlineId = "cloud-outline-unit:current-owner:arc-1";
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({
      syncId: "current-owner", subtype: "ARC_OUTLINE",
      contentJson: { outlineUnits: [{ stableId: "arc-1", type: "arc", title: "New arc", order: 1 }] },
    }),
    record({
      syncId: "current-list", recordType: "PROJECT_DATA",
      subtype: "CHAPTER_LIST_DRAFT", status: "SYNC_STATE",
      sourceRef: ".novelos/plans/chapter-list/draft.json",
      contentJson: { rows: [{ chapter: 1, title: "New chapter", outlineNodeIds: [outlineId] }] },
    }),
  ]);
  assert.deepEqual(graph.linkedLists.chapterPlan.nodeIds, ["CHAPTER-0001"]);
  assert.ok(graph.edges.some((edge) => edge.to === outlineId && edge.kind === "chapter_candidate_outline"));
});


test("an active 10-unit L1 outline appears once when snapshot and Cloud contain the same units", () => {
  const cloudDocumentId = "current-l1-document";
  const stableIds = Array.from({ length: 10 }, (_, index) => `l1-clean-${index + 1}`);
  const oldIds = stableIds.map((stableId) => `outline:${cloudDocumentId}:${stableId}`);
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [
      ...stableIds.map((stableId, index) => ({
        id: oldIds[index], kind: "outline", subtype: "spine",
        label: `Milestone ${index + 1}`, status: "APPROVED",
        provenance: { source: "cloud-outline-current", documentId: cloudDocumentId },
        data: { documentId: cloudDocumentId, stableId, resolutionLevel: 1, order: index + 1 },
      })),
      { id: "owner:document:canon-1", kind: "canon", label: "Canon reference", status: "APPROVED", data: {} },
    ],
    edges: [
      { id: "canonical-canon-link", kind: "outline_links_canon", scope: "outline", role: "canon",
        from: oldIds[0], to: "owner:document:canon-1" },
      { id: "canonical-sequence", kind: "sequence_next", scope: "outline", from: oldIds[0], to: oldIds[1] },
    ],
  }, [record({
    syncId: "current-l1-sync",
    cloudId: cloudDocumentId,
    subtype: "ARC_OUTLINE",
    status: "APPROVED",
    title: "Current L1",
    sourceRef: "outlines/current-l1.md",
    contentJson: {
      resolutionLevel: 1,
      outlineUnits: stableIds.map((stableId, index) => ({
        stableId, type: "spine", title: `Milestone ${index + 1}`, order: index + 1,
      })),
    },
  })]);

  assert.equal(graph.counts.outlineNodes, 10);
  assert.equal(graph.nodes.filter((node) => node.kind === "outline").length, 10);
  assert.equal(graph.nodes.some((node) => oldIds.includes(node.id)), false);
  assert.deepEqual(graph.linkedLists.outline[0].nodeIds,
    stableIds.map((id) => `cloud-outline-unit:current-l1-sync:${id}`));
  assert.ok(graph.edges.some((edge) => edge.kind === "outline_links_canon"
    && edge.from === "cloud-outline-unit:current-l1-sync:l1-clean-1"
    && edge.to === "owner:document:canon-1"));
  assert.ok(graph.edges.some((edge) => edge.kind === "sequence_next"
    && edge.from === "cloud-outline-unit:current-l1-sync:l1-clean-1"
    && edge.to === "cloud-outline-unit:current-l1-sync:l1-clean-2"));
  assert.equal(graph.edges.some((edge) => oldIds.includes(edge.from) || oldIds.includes(edge.to)), false);
  assert.equal(graph.edges.filter((edge) => edge.kind === "sequence_next"
    && edge.from === "cloud-outline-unit:current-l1-sync:l1-clean-1"
    && edge.to === "cloud-outline-unit:current-l1-sync:l1-clean-2").length, 1);
});

test("legacy snapshot nodes are preserved when no matching CURRENT Cloud outline exists", () => {
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [
      { id: "outline:doc-old:stable-a", kind: "outline", subtype: "spine",
        label: "Snapshot only", status: "CURRENT",
        provenance: { source: "cloud-outline-current", documentId: "doc-old" },
        data: { stableId: "stable-a", resolutionLevel: 1 } },
    ],
    edges: [],
  }, [record({
    syncId: "current-sync", cloudId: "doc-new", subtype: "ARC_OUTLINE",
    status: "APPROVED", contentJson: {
      resolutionLevel: 1,
      outlineUnits: [{ stableId: "stable-a", type: "spine", title: "Different owner", order: 1 }],
    },
  })]);
  // The obsolete owner disappears by normal owner validation; a same-name node
  // from a different owner must not be treated as its duplicate.
  assert.equal(graph.nodes.filter((node) => node.kind === "outline").length, 1);
  assert.equal(graph.nodes.some((node) => node.id === "outline:doc-old:stable-a"), false);
});

test("one canonical chapter point owns the manuscript document and all version pointers", () => {
  const graph = buildUnifiedCloudStoryGraph({
    nodes: [
      { id: "CHAPTER-0001", kind: "chapter", subtype: "planned", label: "Chapter 1",
        status: "planned", provenance: {}, data: { chapter: 1 } },
      { id: "owner:document:chapter-doc", kind: "chapter", subtype: "CHAPTER",
        label: "Chapter 1 manuscript", status: "APPROVED", provenance: {},
        data: { documentId: "chapter-doc" } },
    ],
    edges: [{ id: "character-link", kind: "references", from: "character:hero",
      to: "owner:document:chapter-doc" }],
  }, [
    record({ cloudId: "chapter-doc", syncId: "chapter-1", status: "EDIT",
      authorActiveVersionId: "edit-13", activePublicVersionId: "public-8",
      versionId: "edit-13" }),
  ]);
  const chapterNodes = graph.nodes.filter((node) => node.kind === "chapter");
  assert.equal(chapterNodes.length, 1);
  assert.equal(chapterNodes[0].id, "CHAPTER-0001");
  assert.equal(graph.nodes.some((node) => node.id === "owner:document:chapter-doc"), false);
  assert.deepEqual(chapterNodes[0].data.chapterContent, {
    documentId: "chapter-doc", activeVersionId: "edit-13",
    publicVersionId: "public-8", versionHistoryOwnerId: "chapter-doc",
  });
  assert.equal(graph.linkedLists.chapter.nodeCount, 1);
});

test("chapter point is stable across EDIT and PUBLIC version switches", () => {
  const point = { id: "CHAPTER-0003", kind: "chapter", label: "Chương 003", subtype: "planned",
    status: "planned", provenance: {}, data: { chapter: 3 } };
  const run = (active, publicId) => buildUnifiedCloudStoryGraph(
    { nodes: [point], edges: [] },
    [record({ syncId: "chapter-3", cloudId: "chapter-document-3",
      sourceRef: "chapters/chapter-0003.md", status: "EDIT",
      versionId: active, authorActiveVersionId: active, activePublicVersionId: publicId })],
  );
  const edit = run("edit-v2", "public-v1");
  const published = run("edit-v3", "public-v3");
  assert.deepEqual(edit.linkedLists.chapter.nodeIds, ["CHAPTER-0003"]);
  assert.deepEqual(published.linkedLists.chapter.nodeIds, ["CHAPTER-0003"]);
  assert.equal(edit.nodes.find((node) => node.id === "CHAPTER-0003").data.chapterContent.activeVersionId, "edit-v2");
  assert.equal(published.nodes.find((node) => node.id === "CHAPTER-0003").data.chapterContent.publicVersionId, "public-v3");
});

test("RAW only chapters create a single Chapter Point without an approved manuscript", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [
    record({ cloudId: "chapter-raw", syncId: "chapter-1", status: "RAW",
      sourceRef: "chapters/chapter-0001.md", versionId: "raw-v1" }),
  ]);
  assert.equal(graph.counts.chapterNodes, 1);
  assert.equal(graph.nodes.filter((node) => node.kind === "chapter").length, 1);
  assert.equal(graph.nodes[0].data.chapterContent.activeVersionId, "raw-v1");
  assert.equal(graph.nodes[0].data.chapterContent.publicVersionId, null);
});

test("approved foreshadow registry projects stable nodes without inventing placements", () => {
  const registry = record({
    syncId: "fs-registry",
    cloudId: "registry-owner",
    subtype: "THREAD",
    title: "PHỤC BÚT CURRENT — NODE REGISTRY",
    status: "APPROVED",
    sourceRef: "canon/07-phuc-but/001_PHUC_BUT_CURRENT.md",
    contentMd: [
      "## [FORESHADOW-NODE:FS-ONE] Hạt ngủ",
      "**Status:** OPEN",
      "**Placement outline:** NONE",
      "**Payoff outline:** NONE",
      "## [FORESHADOW-NODE:FS-TWO] Đời Hư",
      "**Status:** INCOMPLETE_UNPAID",
      "**Placement outline:** NONE",
      "**Payoff outline:** NONE",
    ].join("\n"),
  });
  const graph = buildUnifiedCloudStoryGraph(null, [registry]);
  const one = graph.nodes.find((node) => node.id === "FS-ONE");
  const two = graph.nodes.find((node) => node.id === "FS-TWO");
  assert.equal(one.kind, "foreshadow");
  assert.equal(one.status, "OPEN");
  assert.equal(one.data.documentId, "registry-owner");
  assert.equal(one.data.placementOutline, "NONE");
  assert.equal(two.status, "INCOMPLETE_UNPAID");
  assert.equal(two.label, "Đời Hư");
  assert.equal(graph.edges.some((edge) =>
    /foreshadow_(?:outline_placement|outline_payoff|chapter_placement|chapter_payoff)/u.test(edge.kind)), false);

  // Rebuilding with the prior projection does not duplicate stable items.
  const again = buildUnifiedCloudStoryGraph(graph, [registry]);
  assert.equal(again.nodes.filter((node) => node.id === "FS-ONE").length, 1);
  assert.equal(again.nodes.filter((node) => node.id === "FS-TWO").length, 1);
  // A deleted source may not materialize CURRENT registry items.
  const deleted = buildUnifiedCloudStoryGraph(graph, [{ ...registry, deleted: true }]);
  assert.equal(deleted.nodes.some((node) => node.id === "FS-ONE"), false);
});

test("timeline points layer Character Projection nodes onto Cloud chapter nodes", () => {
  const points = [
    { chapter: 1, chapterId: "chapter-document-1", chapterVersionId: "version-1",
      sourceStatus: "approved", projectionStatus: "current",
      projections: [
        { id: "chapter-document-1::profile-a", characterId: "profile-a",
          characterSourcePath: "characters/a.md", name: "A",
          stateAfterChapter: { location: "Túy Vân Sơn" },
          evidence: [{ excerptOrRange: "A bước qua cổng." }] },
        { id: "chapter-document-1::profile-b", characterId: "profile-b",
          characterSourcePath: "characters/b.md", name: "B",
          stateAfterChapter: { location: "Túy Vân Sơn" },
          evidence: [{ excerptOrRange: "B cúi đầu." }] },
      ] },
    { chapter: 2, chapterId: "chapter-document-2", chapterVersionId: "version-2",
      sourceStatus: "approved", projectionStatus: "current",
      projections: [
        { id: "chapter-document-2::profile-b", characterId: "profile-b",
          characterSourcePath: "characters/b.md", name: "B",
          stateAfterChapter: { location: "Qua ải" },
          evidence: [{ excerptOrRange: "B qua ải." }] },
      ] },
  ];
  const profiles = [
    { id: "profile-a", label: "A", sourcePath: "characters/a.md" },
    { id: "profile-b", label: "B", sourcePath: "characters/b.md" },
  ];
  const generation = { timelineGeneratedAt: "2026-11-25T00:00:00.000Z", sourceKnowledgeVersion: 106 };
  const graph = buildUnifiedCloudStoryGraph(null, [
    record(),
    record({
      syncId: "chapter-2",
      title: "Chương 2 · Qua ải",
      sourceRef: "manuscript/ready/chapter-0002.md",
      contentHash: "hash-2",
      versionId: "version-2",
    }),
  ], [], points, profiles, generation);

  // Section 9.1: A@1, B@1, B@2 — and no A@2.
  const projections = graph.nodes.filter((node) => node.kind === "character-projection");
  assert.equal(projections.length, 3);
  assert.equal(graph.counts.projectionNodes, 3);
  assert.equal(projections.some((node) => node.id === "projection:chapter-document-2::profile-a"), false);
  // Edges land on the existing Cloud chapter nodes, not on fresh CHAPTER-NNNN nodes.
  assert.equal(graph.nodes.some((node) => node.id === "CHAPTER-0001"), false);
  assert.deepEqual(graph.linkedLists.chapter.nodeIds, ["cloud-chapter:chapter-1", "cloud-chapter:chapter-2"]);
  const aAt1 = projections.find((node) => node.id === "projection:chapter-document-1::profile-a");
  assert.equal(aAt1.data.generation.sourceKnowledgeVersion, 106);
  assert.equal(aAt1.data.derivedFrom, "ai");
  assert.equal(aAt1.status, "current");
  const aEdges = graph.edges.filter((edge) => edge.from === aAt1.id);
  assert.deepEqual(aEdges.map((edge) => edge.kind).sort(), ["projection_at_chapter", "projection_of_character"]);
  assert.equal(aEdges.find((edge) => edge.kind === "projection_at_chapter").to, "cloud-chapter:chapter-1");
  assert.equal(aEdges.find((edge) => edge.kind === "projection_of_character").to, "profile:profile-a");
  // The projection edges are also embedded in the projection node's links.
  const linkKeys = Object.keys(aAt1.data.links ?? {});
  assert.ok(linkKeys.some((key) => JSON.parse(key)[0] === "projection_at_chapter"));
  assert.ok(linkKeys.some((key) => JSON.parse(key)[0] === "projection_of_character"));
  // Chapter sequencing is untouched by the layering.
  assert.equal(graph.nodes.find((node) => node.id === "cloud-chapter:chapter-1").data.next, "cloud-chapter:chapter-2");
  assert.equal(graph.nodes.find((node) => node.id === "cloud-chapter:chapter-2").data.next, null);
  // Layering twice over a graph that already carries the nodes adds nothing.
  const again = buildUnifiedCloudStoryGraph(graph, [], [], points, profiles, generation);
  assert.equal(again.nodes.filter((node) => node.kind === "character-projection").length, 3);
  assert.equal(again.counts.projectionNodes, 3);
});

test("a snapshot projection node and a checkpoint point with the same id layer into one node (§9.8)", () => {
  const points = [
    { chapter: 1, chapterId: "chapter-document-1", chapterVersionId: "version-1",
      sourceStatus: "approved", projectionStatus: "current",
      projections: [
        { id: "chapter-document-1::profile-a", characterId: "profile-a",
          characterSourcePath: "characters/a.md", name: "A",
          stateAfterChapter: { location: "Túy Vân Sơn" },
          evidence: [{ excerptOrRange: "A bước qua cổng." }] },
      ] },
  ];
  const profiles = [{ id: "profile-a", label: "A", sourcePath: "characters/a.md" }];
  const generation = { timelineGeneratedAt: "2026-11-25T00:00:00.000Z", sourceKnowledgeVersion: 106 };
  // The Local-synced snapshot already carries the same projection id with a
  // stale payload (uploaded before the Cloud checkpoint settled).
  const snapshot = {
    nodes: [
      { id: "CHAPTER-0001", kind: "chapter", status: "current",
        provenance: { source: "local-workspace-current-record" },
        data: { chapter: 1 } },
      { id: "projection:chapter-document-1::profile-a", kind: "character-projection",
        subtype: "chapter-character-state", label: "A", status: "current",
        provenance: { source: "chapter-state-timeline", chapterId: "chapter-document-1",
          characterId: "profile-a", sourceFile: "characters/a.md" },
        data: { chapter: 1, characterId: "profile-a", chapterId: "chapter-document-1",
          stateAfterChapter: { location: "Cũ" }, stale: false } },
    ],
    edges: [
      { id: "projection:chapter-document-1::profile-a:chapter", kind: "projection_at_chapter",
        from: "projection:chapter-document-1::profile-a", to: "CHAPTER-0001" },
    ],
  };
  const graph = buildUnifiedCloudStoryGraph(snapshot, [], [], points, profiles, generation);
  const projections = graph.nodes.filter((node) => node.id === "projection:chapter-document-1::profile-a");
  assert.equal(projections.length, 1);
  // The checkpoint wins: the node carries the settled payload + generation.
  assert.equal(projections[0].data.stateAfterChapter.location, "Túy Vân Sơn");
  assert.equal(projections[0].data.generation.sourceKnowledgeVersion, 106);
  assert.equal(graph.counts.projectionNodes, 1);
  assert.equal(graph.edges.filter((edge) => edge.kind === "projection_at_chapter"
    && edge.from === "projection:chapter-document-1::profile-a").length, 1);
  assert.equal(graph.edges.filter((edge) => edge.kind === "projection_of_character"
    && edge.from === "projection:chapter-document-1::profile-a").length, 1);
});

test("paged Cloud layering keeps only projections attached to the loaded page", () => {
  const pageGraph = {
    schemaVersion: "cloud-author-story-graph/1.0",
    generatedAt: null,
    status: "ACTIVE",
    counts: { nodes: 3, edges: 1, sourceNodes: 0, outlineNodes: 0, chapterNodes: 2,
      foreshadowNodes: 0, canonLikeNodes: 0, criticalIssues: 0, warnings: 0 },
    coverage: { indexedSourceFiles: 0, sourceNodes: 0, ungraphedSourceFiles: [], pendingSemanticMigrations: [] },
    linkedLists: {
      outline: [],
      chapter: { nodeCount: 0, headIds: [], tailIds: [], nodeIds: [] },
      chapterPlan: { nodeCount: 2, headIds: ["cloud-chapter:chapter-1"],
        tailIds: ["cloud-chapter:chapter-2"],
        nodeIds: ["cloud-chapter:chapter-1", "cloud-chapter:chapter-2"] },
    },
    issues: [],
    nodes: [
      { id: "cloud-chapter:chapter-1", kind: "chapter", status: "current",
        provenance: { source: "cloud-current-record" },
        data: { chapter: 1, next: "cloud-chapter:chapter-2" } },
      { id: "cloud-chapter:chapter-2", kind: "chapter", status: "current",
        provenance: { source: "cloud-current-record" }, data: { chapter: 2, next: null } },
      { id: "outline:arc", kind: "outline", status: "current",
        provenance: { source: "cloud-outline-current" }, data: {} },
    ],
    edges: [
      { id: "edge:sequence:1:2", kind: "sequence_next",
        from: "cloud-chapter:chapter-1", to: "cloud-chapter:chapter-2", scope: "chapter" },
    ],
  };
  const points = [1, 2, 3].map((chapter) => ({
    chapter, chapterId: `chapter-document-${chapter}`, chapterVersionId: `version-${chapter}`,
    sourceStatus: "approved", projectionStatus: "current",
    projections: [{ id: `chapter-document-${chapter}::profile-a`, characterId: "profile-a",
      characterSourcePath: "characters/a.md", name: "A",
      stateAfterChapter: { location: `Chỗ ${chapter}` },
      evidence: [{ excerptOrRange: "A." }] }],
  }));
  const profiles = [{ id: "profile-a", label: "A", sourcePath: "characters/a.md" }];
  const layered = layerTimelineProjectionsOntoPagedCloudGraph(pageGraph, points, profiles, null);
  // Only chapters 1–2 are on the page: their projections layer, chapter 3's does not.
  assert.equal(layered.nodes.filter((node) => node.kind === "character-projection").length, 2);
  assert.equal(layered.counts.projectionNodes, 2);
  assert.equal(layered.nodes.some((node) => node.id === "projection:chapter-document-3::profile-a"), false);
  assert.equal(layered.nodes.some((node) => node.id === "CHAPTER-0003"), false);
  // The page's own linked lists and chapter `next` pointers survive the overlay.
  assert.deepEqual(layered.linkedLists.chapterPlan.nodeIds, ["cloud-chapter:chapter-1", "cloud-chapter:chapter-2"]);
  assert.equal(layered.nodes.find((node) => node.id === "cloud-chapter:chapter-1").data.next, "cloud-chapter:chapter-2");
  assert.equal(layered.nodes.find((node) => node.id === "cloud-chapter:chapter-2").data.next, null);
  // Projection edges land on the page chapter nodes, and the character node is kept.
  const aAt1 = layered.nodes.find((node) => node.id === "projection:chapter-document-1::profile-a");
  const aEdges = layered.edges.filter((edge) => edge.from === aAt1.id);
  assert.deepEqual(aEdges.map((edge) => edge.kind).sort(), ["projection_at_chapter", "projection_of_character"]);
  assert.equal(aEdges.find((edge) => edge.kind === "projection_at_chapter").to, "cloud-chapter:chapter-1");
  assert.equal(aEdges.find((edge) => edge.kind === "projection_of_character").to, "profile:profile-a");
  // Idempotent: layering the already-layered page adds nothing.
  const again = layerTimelineProjectionsOntoPagedCloudGraph(layered, points, profiles, null);
  assert.equal(again.nodes.filter((node) => node.kind === "character-projection").length, 2);
  assert.equal(again.counts.projectionNodes, 2);
});

test("paged Cloud layering without timeline points returns the page unchanged", () => {
  const pageGraph = {
    schemaVersion: "cloud-author-story-graph/1.0",
    generatedAt: null,
    status: "ACTIVE",
    counts: { nodes: 1, edges: 0 },
    coverage: { indexedSourceFiles: 0, sourceNodes: 0, ungraphedSourceFiles: [], pendingSemanticMigrations: [] },
    linkedLists: { outline: [], chapter: { nodeCount: 0, headIds: [], tailIds: [], nodeIds: [] } },
    issues: [],
    nodes: [{ id: "cloud-chapter:chapter-1", kind: "chapter", status: "current",
      provenance: { source: "cloud-current-record" }, data: { chapter: 1, next: null } }],
    edges: [],
  };
  assert.equal(layerTimelineProjectionsOntoPagedCloudGraph(pageGraph, [], [], null), pageGraph);
  assert.equal(layerTimelineProjectionsOntoPagedCloudGraph(null, [], [], null), null);
});

test("without timeline points the unified graph carries no projection nodes", () => {
  const graph = buildUnifiedCloudStoryGraph(null, [record()]);
  assert.equal(graph.nodes.some((node) => node.kind === "character-projection"), false);
  assert.equal(graph.counts.projectionNodes ?? 0, 0);
});
