import assert from "node:assert/strict";
import test from "node:test";
import {
  applyOutlineGraphSidecar,
  buildLocalWorkspaceStoryGraph,
  validateLocalWorkspaceStoryGraph,
} from "./local-story-graph-rebuild.mjs";

const OWNER_SYNC_ID = "d0ad992f-0699-5ca5-8576-82b777d32583";
const OWNER_CLOUD_ID = "fcd857e9-5097-5b89-802e-e23bac131e63";

function record(overrides = {}) {
  return {
    syncId: OWNER_SYNC_ID,
    cloudId: OWNER_CLOUD_ID,
    recordType: "DOCUMENT",
    subtype: "CANON",
    title: "Current canon",
    sourceRef: "canon/current.md",
    status: "APPROVED",
    contentMd: "# Current canon\n",
    contentJson: {},
    ...overrides,
  };
}

test("stable owner identity survives a source-path rename", () => {
  const before = buildLocalWorkspaceStoryGraph({ records: [record()] });
  const after = buildLocalWorkspaceStoryGraph({
    records: [record({ sourceRef: "canon/refactored/current.md" })],
  });

  assert.equal(before.nodes[0].id, after.nodes[0].id);
  assert.equal(after.nodes[0].provenance.cloudId, OWNER_CLOUD_ID);
  assert.equal(after.nodes[0].data.ownerSource, "canon/refactored/current.md");
});

test("library owners expose type, scope, source path, and research classification", () => {
  const motif = record({
    syncId: "5f27eb67-8962-52ea-91cf-b424f556ed7e",
    cloudId: "4a032d53-89a4-5368-bd6d-612be2340290",
    recordType: "MOTIF",
    subtype: "PLOT",
    title: "Shared motif",
    sourceRef: "library/motifs/shared.md",
    contentJson: { resourceScope: "GLOBAL" },
  });
  const research = record({
    syncId: "e7c71278-af15-56f5-be62-a5756e84bd0d",
    cloudId: "ca55ca3f-9da7-5ca0-b1f7-a616f3b807b9",
    recordType: "DOCUMENT",
    subtype: "RESEARCH_NOTE",
    title: "Research note",
    sourceRef: "research/cultivation.md",
  });
  const character = record({
    syncId: "54efe7aa-0ca9-54fe-bdb3-a00b18b1eb9e",
    cloudId: "60afebc5-7fe1-5ec4-a083-1192d5322c7c",
    recordType: "ENTITY",
    subtype: "CHARACTER",
    title: "Hero",
    sourceRef: "characters/hero.md",
  });

  const graph = buildLocalWorkspaceStoryGraph({ records: [motif, research, character] });
  const motifNode = graph.nodes.find((node) => node.data?.ownerId === motif.cloudId);
  const researchNode = graph.nodes.find((node) => node.data?.ownerId === research.cloudId);

  assert.equal(motifNode.kind, "motif");
  assert.equal(motifNode.data.resourceType, "MOTIF");
  assert.equal(motifNode.data.resourceScope, "GLOBAL");
  assert.equal(motifNode.provenance.sourceFile, motif.sourceRef);
  assert.equal(researchNode.kind, "research");
  assert.equal(researchNode.data.resourceType, "RESEARCH_NOTE");
  assert.equal(researchNode.data.resourceScope, "PROJECT");
  assert.equal(
    graph.nodes.find((node) => node.data?.ownerId === character.cloudId).data.resourceType,
    "CHARACTER",
  );
});

test("plain approved outline headings rebuild as ordered stable semantic units", () => {
  const graph = buildLocalWorkspaceStoryGraph({
    records: [record({
      subtype: "ARC_OUTLINE",
      title: "L1",
      sourceRef: "outlines/l1.md",
      contentMd: [
        "## 1. Opening",
        "First movement.",
        "",
        "## 2. Crossing",
        "Second movement.",
      ].join("\n"),
      contentJson: { resolutionLevel: 1 },
    })],
  });

  const outline = graph.nodes.filter((node) => node.kind === "outline");
  assert.deepEqual(outline.map((node) => node.label), ["Opening", "Crossing"]);
  assert.deepEqual(outline.map((node) => node.data.order), [1, 2]);
  assert.deepEqual(outline.map((node) => node.data.stableId), ["l1-001", "l1-002"]);
  assert.ok(graph.edges.some((edge) =>
    edge.kind === "sequence_next" && edge.from === outline[0].id && edge.to === outline[1].id));
});

test("local outline next crosses parents and documents and ends once", () => {
  const records = [
    record({ syncId: "outline-a", cloudId: "outline-a-id", subtype: "ARC_OUTLINE",
      sourceRef: "outlines/a.md", contentJson: { outlineUnits: [
        { stableId: "root", type: "arc", title: "Root", order: 1, next: null },
        { stableId: "child", type: "phase", title: "Child", parentId: "root", order: 2 },
      ] } }),
    record({ syncId: "outline-b", cloudId: "outline-b-id", subtype: "ARC_OUTLINE",
      sourceRef: "outlines/b.md", contentJson: { outlineUnits: [
        { stableId: "last", type: "arc", title: "Last", order: 1 },
      ] } }),
  ];
  const graph = buildLocalWorkspaceStoryGraph({ records });
  const ids = graph.linkedLists.outline[0].nodeIds;
  assert.equal(graph.linkedLists.outline.length, 1);
  assert.deepEqual(ids.map((id) => graph.nodes.find((node) => node.id === id).data.stableId),
    ["root", "child", "last"]);
  assert.deepEqual(ids.map((id) => graph.nodes.find((node) => node.id === id).data.next),
    [ids[1], ids[2], null]);
});

test("archived and soft-deleted records are not restored", () => {
  const graph = buildLocalWorkspaceStoryGraph({ records: [
    record(),
    record({ syncId: "5f27eb67-8962-52ea-91cf-b424f556ed7e", cloudId: "4a032d53-89a4-5368-bd6d-612be2340290", status: "ARCHIVED" }),
    record({ syncId: "e7c71278-af15-56f5-be62-a5756e84bd0d", cloudId: "ca55ca3f-9da7-5ca0-b1f7-a616f3b807b9", status: "DELETED" }),
    record({ syncId: "54efe7aa-0ca9-54fe-bdb3-a00b18b1eb9e", cloudId: "60afebc5-7fe1-5ec4-a083-1192d5322c7c", status: "SUPERSEDED" }),
    record({ syncId: "cfb73569-c505-51a4-83a6-ad89ff123bf7", cloudId: "3174ff61-b68c-5ed3-abb8-23c70adb4b52", sourceRef: "canon/archive/old.md" }),
  ] });

  assert.equal(graph.nodes.filter((node) => node.kind === "canon").length, 1);
  assert.equal(graph.coverage.excludedInactiveRecords, 4);
});

test("declared references never disappear silently when their owner cannot resolve", () => {
  const graph = buildLocalWorkspaceStoryGraph({ records: [record({
    subtype: "ARC_OUTLINE",
    sourceRef: "outlines/l1.json.md",
    contentJson: {
      outlineUnits: [{
        stableId: "l1-a",
        type: "macro",
        title: "Opening",
        order: 1,
        references: [{ type: "CANON", ownerId: "missing-owner" }],
      }],
    },
  })] });

  assert.equal(graph.edges.filter((edge) => edge.kind === "outline_links_canon").length, 0);
  assert.ok(graph.issues.some((issue) => issue.code === "GRAPH_REFERENCE_OWNER_NOT_FOUND"));
  assert.equal(graph.counts.invalidDeclaredLinks, 1);
});

test("explicit canonLinks resolve by the same stable owner and source path", () => {
  const canon = record({
    syncId: "5f27eb67-8962-52ea-91cf-b424f556ed7e",
    cloudId: "4a032d53-89a4-5368-bd6d-612be2340290",
    sourceRef: "canon/world/current.md",
  });
  const outline = record({
    subtype: "ARC_OUTLINE",
    title: "L1",
    sourceRef: "outlines/l1.md",
    contentJson: {
      resolutionLevel: 1,
      outlineUnits: [{
        stableId: "l1-001",
        type: "macro",
        title: "Opening",
        order: 1,
        canonLinks: [{ ownerId: canon.cloudId, sourcePath: canon.sourceRef }],
      }],
    },
  });

  const graph = buildLocalWorkspaceStoryGraph({ records: [outline, canon] });

  assert.equal(graph.counts.validDeclaredLinks, 1);
  assert.equal(graph.counts.invalidDeclaredLinks, 0);
  assert.equal(graph.edges.filter((edge) => edge.kind === "outline_links_canon").length, 1);
});

test("declared owner and source path must resolve to the same current owner", () => {
  const first = record({
    syncId: "5f27eb67-8962-52ea-91cf-b424f556ed7e",
    cloudId: "4a032d53-89a4-5368-bd6d-612be2340290",
    sourceRef: "canon/world/first.md",
  });
  const second = record({
    syncId: "e7c71278-af15-56f5-be62-a5756e84bd0d",
    cloudId: "ca55ca3f-9da7-5ca0-b1f7-a616f3b807b9",
    sourceRef: "canon/world/second.md",
  });
  const outline = record({
    subtype: "ARC_OUTLINE",
    sourceRef: "outlines/l1.md",
    contentJson: {
      resolutionLevel: 1,
      outlineUnits: [{
        stableId: "l1-001",
        title: "Opening",
        order: 1,
        canonLinks: [{ ownerId: first.cloudId, sourcePath: second.sourceRef }],
      }],
    },
  });

  const graph = buildLocalWorkspaceStoryGraph({ records: [outline, first, second] });

  assert.equal(graph.counts.validDeclaredLinks, 0);
  assert.equal(graph.counts.invalidDeclaredLinks, 1);
  assert.ok(graph.issues.some((issue) => issue.code === "GRAPH_REFERENCE_OWNER_MISMATCH"));
});

test("outline graph sidecar preserves Markdown units and allows explicit empty canonLinks", () => {
  const outline = record({
    subtype: "ARC_OUTLINE",
    title: "L1",
    sourceRef: "outlines/l1.md",
    contentMd: [
      "## 1. Opening",
      "First movement.",
      "",
      "## 2. Crossing",
      "Second movement.",
    ].join("\n"),
    contentJson: { resolutionLevel: 1 },
  });
  const merged = applyOutlineGraphSidecar(outline, {
    formatVersion: 1,
    source: {
      sourcePath: outline.sourceRef,
      syncId: outline.syncId,
      ownerId: outline.cloudId,
    },
    outlineUnits: [
      { stableId: "l1-001", canonLinks: [{ ownerId: "canon-owner", sourcePath: "canon/a.md" }] },
      { stableId: "l1-002", canonLinks: [] },
    ],
  });

  assert.equal(merged.contentMd, outline.contentMd);
  assert.deepEqual(merged.contentJson.outlineUnits.map((unit) => unit.title), ["Opening", "Crossing"]);
  assert.deepEqual(merged.contentJson.outlineUnits.map((unit) => unit.order), [1, 2]);
  assert.equal(merged.contentJson.outlineUnits[0].canonLinks.length, 1);
  assert.deepEqual(merged.contentJson.outlineUnits[1].canonLinks, []);
});

test("outline graph sidecar rejects a source identity mismatch", () => {
  const outline = record({
    subtype: "ARC_OUTLINE",
    sourceRef: "outlines/l1.md",
    contentJson: { resolutionLevel: 1 },
    contentMd: "## 1. Opening\n",
  });

  assert.throws(() => applyOutlineGraphSidecar(outline, {
    formatVersion: 1,
    source: {
      sourcePath: outline.sourceRef,
      syncId: "wrong-sync-id",
      ownerId: outline.cloudId,
    },
    outlineUnits: [{ stableId: "l1-001", canonLinks: [] }],
  }), /OUTLINE_GRAPH_SIDECAR_SOURCE_MISMATCH/u);
});

test("outline sidecar maps Markdown IDs to matching structured units without replacing their content", () => {
  const outline = record({
    subtype: "ARC_OUTLINE",
    title: "L1",
    sourceRef: "outlines/l1.md",
    contentMd: "## 1. Opening\n\n## 2. Crossing\n",
    contentJson: {
      resolutionLevel: 1,
      outlineUnits: [
        { stableId: "l1-clean-1", title: "Opening", order: 1, summary: "Author detail", references: [] },
        { stableId: "l1-clean-2", title: "Crossing", order: 2, summary: "More detail", references: [] },
      ],
    },
  });
  const sidecar = {
    formatVersion: 1,
    source: { sourcePath: outline.sourceRef, syncId: outline.syncId, ownerId: outline.cloudId },
    outlineUnits: [
      { stableId: "l1-001", canonLinks: [{ ownerId: "canon-owner", sourcePath: "canon/a.md" }] },
      { stableId: "l1-002", canonLinks: [] },
    ],
  };

  const merged = applyOutlineGraphSidecar(outline, sidecar);
  assert.deepEqual(merged.contentJson.outlineUnits.map((unit) => unit.stableId),
    ["l1-clean-1", "l1-clean-2"]);
  assert.deepEqual(merged.contentJson.outlineUnits.map((unit) => unit.summary),
    ["Author detail", "More detail"]);
  assert.equal(merged.contentJson.outlineUnits[0].canonLinks.length, 1);
  assert.deepEqual(merged.contentJson.outlineUnits[1].canonLinks, []);

  const changed = {
    ...outline,
    contentJson: {
      ...outline.contentJson,
      outlineUnits: [
        outline.contentJson.outlineUnits[0],
        { ...outline.contentJson.outlineUnits[1], title: "Different beat" },
      ],
    },
  };
  assert.throws(() => applyOutlineGraphSidecar(changed, sidecar),
    /OUTLINE_GRAPH_SIDECAR_UNIT_INVALID/u);
});

test("explicit Markdown owner links become stable relationships without dangling edges", () => {
  const target = record({
    syncId: "5f27eb67-8962-52ea-91cf-b424f556ed7e",
    cloudId: "4a032d53-89a4-5368-bd6d-612be2340290",
    sourceRef: "canon/world/current.md",
  });
  const source = record({
    contentMd: "# Current canon\n\nSee [world](./world/current.md).",
  });
  const graph = buildLocalWorkspaceStoryGraph({ records: [source, target] });
  const sourceNode = graph.nodes.find((node) => node.data?.ownerId === OWNER_CLOUD_ID);
  const targetNode = graph.nodes.find((node) => node.data?.ownerId === target.cloudId);

  assert.ok(graph.edges.some((edge) =>
    edge.kind === "references" && edge.from === sourceNode.id && edge.to === targetNode.id));
  assert.equal(validateLocalWorkspaceStoryGraph(graph).valid, true);
});

test("orphan Markdown links are reported but never materialized as dangling edges", () => {
  const graph = buildLocalWorkspaceStoryGraph({ records: [record({
    contentMd: "# Current canon\n\nSee [missing](./missing.md).",
  })] });

  assert.ok(graph.issues.some((issue) => issue.code === "ORPHAN_SOURCE_LINK"));
  assert.equal(graph.edges.length, 0);
  assert.equal(validateLocalWorkspaceStoryGraph(graph).valid, true);
});

test("duplicate stable owners are reported and fail integrity validation", () => {
  const graph = buildLocalWorkspaceStoryGraph({ records: [
    record(),
    record({ sourceRef: "canon/duplicate.md" }),
  ] });
  const validation = validateLocalWorkspaceStoryGraph(graph);

  assert.ok(graph.issues.some((issue) => issue.code === "DUPLICATE_OWNER_ID"));
  assert.equal(validation.valid, false);
});

test("rebuild is deterministic and creates no duplicate nodes or edges", () => {
  const input = { records: [record()], generatedAt: "2026-10-09T12:00:00.000Z" };
  const first = buildLocalWorkspaceStoryGraph(input);
  const second = buildLocalWorkspaceStoryGraph(input);

  assert.deepEqual(second, first);
  assert.equal(new Set(first.nodes.map((node) => node.id)).size, first.nodes.length);
  assert.equal(new Set(first.edges.map((edge) => edge.id)).size, first.edges.length);
  assert.equal(validateLocalWorkspaceStoryGraph(first).valid, true);
});
