import assert from "node:assert/strict";
import test from "node:test";
import { needsStoryGraphUpload, storyGraphUploadBatches, storyGraphViewMeta } from "./story-graph-upload.mjs";

test("story graph upload is skipped when Local and Cloud hashes match", () => {
  assert.equal(needsStoryGraphUpload("same", "same"), false);
  assert.equal(needsStoryGraphUpload("local-new", "cloud-old"), true);
  assert.equal(needsStoryGraphUpload("local-new", null), true);
});

test("story graph upload sends node-owned links in bounded node batches", () => {
  const graph = {
    schemaVersion: "story-graph/v1",
    generatedAt: "2026-09-08T00:00:00.000Z",
    status: "ready",
    counts: { nodes: 3, edges: 2 },
    coverage: { indexedSourceFiles: 0 },
    linkedLists: {
      outline: [{ nodeIds: ["P1-A", "P1-B"] }],
      chapter: { nodeIds: ["CHAPTER-0001"] },
    },
    issues: [],
    nodes: [
      { id: "P1-A", data: { next: "P1-B" } },
      { id: "P1-B", data: { next: null } },
      { id: "CHAPTER-0001", data: { candidateOutlines: ["P1-A"] } },
    ],
    edges: [
      { id: "outline-next", kind: "sequence_next", from: "P1-A", to: "P1-B", scope: "outline" },
      { id: "chapter-outline", kind: "chapter_candidate_outline", from: "CHAPTER-0001", to: "P1-A" },
    ],
  };

  const batches = storyGraphUploadBatches(graph, 2);
  assert.deepEqual(batches.nodes.map((batch) => batch.map((node) => node.id)), [
    ["P1-A", "P1-B"],
    ["CHAPTER-0001"],
  ]);
  assert.equal("edges" in batches, false);
  assert.equal(batches.nodes[0][0].data.next, "P1-B");
  assert.deepEqual(storyGraphViewMeta(graph).linkedLists, graph.linkedLists);
});
