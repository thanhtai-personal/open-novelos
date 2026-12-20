import assert from "node:assert/strict";
import test from "node:test";
import {
  clearDirtyNodes,
  markDirtyNodesForSourceChanges,
  updatedDirtyNodeIdsForSourceEdits,
  withDirtyNodeState,
} from "./story-dirty-runtime.mjs";

const graph = {
  nodes: [
    { id: "SRC--canon--world-md", kind: "world", provenance: { sourceFile: "canon/world.md" }, data: {} },
    { id: "WORLD--RIVER", kind: "geography", provenance: { sourceFile: "story-graph/nodes/river.json" }, data: { ownerSource: "canon/world.md" } },
    { id: "OUTLINE--ARC-1", kind: "outline", provenance: { sourceFile: "canon/outline.md" }, data: {} },
    { id: "CHAPTER-0001", kind: "chapter", provenance: { runtime: true }, data: {} },
    { id: "OUTLINE--ARC-2", kind: "outline", provenance: { sourceFile: "canon/outline.md" }, data: {} },
  ],
  edges: [
    { id: "e1", kind: "outline_links_canon", from: "OUTLINE--ARC-1", to: "WORLD--RIVER" },
    { id: "e2", kind: "chapter_candidate_outline", from: "CHAPTER-0001", to: "OUTLINE--ARC-1" },
    { id: "e3", kind: "sequence_next", from: "OUTLINE--ARC-1", to: "OUTLINE--ARC-2", scope: "outline" },
  ],
};

test("source changes dirty owner nodes and directly dependent semantic nodes, not sequence neighbors", () => {
  const ledger = markDirtyNodesForSourceChanges({
    ledger: { schemaVersion: "1.0", entries: [] },
    graph,
    changedFiles: [{ path: "canon/world.md", change: "modified" }],
    sourceHashes: { "canon/world.md": "hash-2" },
    markedAt: "2026-09-28T00:00:00.000Z",
  });

  assert.deepEqual(ledger.entries.map((entry) => entry.nodeId).sort(), [
    "OUTLINE--ARC-1",
    "SRC--canon--world-md",
    "WORLD--RIVER",
  ]);
  assert.deepEqual(ledger.entries.find((entry) => entry.nodeId === "WORLD--RIVER").sourceHashes, {
    "canon/world.md": "hash-2",
  });
});

test("dirty state is visible on graph nodes and only explicitly updated nodes are cleared", () => {
  const dirty = {
    schemaVersion: "1.0",
    entries: [
      { nodeId: "WORLD--RIVER", sourcePaths: ["canon/world.md"], sourceHashes: { "canon/world.md": "h1" }, markedAt: "t1" },
      { nodeId: "OUTLINE--ARC-1", sourcePaths: ["canon/world.md"], sourceHashes: { "canon/world.md": "h1" }, markedAt: "t1" },
    ],
  };

  const projected = withDirtyNodeState(graph, dirty);
  assert.equal(projected.nodes.find((node) => node.id === "WORLD--RIVER").data.dirty, true);
  assert.equal(projected.nodes.find((node) => node.id === "WORLD--RIVER").data.dirtySources[0], "canon/world.md");
  assert.equal(projected.nodes.find((node) => node.id === "OUTLINE--ARC-1").data.dirty, true);

  const cleared = clearDirtyNodes(dirty, ["WORLD--RIVER"]);
  assert.deepEqual(cleared.entries.map((entry) => entry.nodeId), ["OUTLINE--ARC-1"]);
});

test("graph edit source files are not treated as author-document changes", () => {
  const ledger = markDirtyNodesForSourceChanges({
    ledger: { schemaVersion: "1.0", entries: [] },
    graph,
    changedFiles: [{ path: "story-graph/nodes/WORLD--RIVER.json", change: "modified" }],
    sourceHashes: {},
    markedAt: "2026-09-28T00:00:00.000Z",
  });
  assert.deepEqual(ledger.entries, []);
});

test("only changed, successfully materialized node upserts clear dirty state", () => {
  const ids = updatedDirtyNodeIdsForSourceEdits({
    sourceEdits: [
      { sourceFile: "story-graph/nodes/WORLD--RIVER.json", entity: "node", operation: "upsert", node: { id: "WORLD--RIVER" } },
      { sourceFile: "story-graph/nodes/OUTLINE--ARC-1.json", entity: "node", operation: "upsert", node: { id: "OUTLINE--ARC-1" } },
      { sourceFile: "story-graph/nodes/OUTLINE--ARC-2.json", entity: "node", operation: "delete", id: "OUTLINE--ARC-2" },
    ],
    changedFiles: [{ path: "story-graph/nodes/WORLD--RIVER.json", change: "modified" }],
    graph,
  });
  assert.deepEqual(ids, ["WORLD--RIVER"]);
});
