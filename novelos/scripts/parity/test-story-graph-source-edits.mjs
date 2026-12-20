import assert from "node:assert/strict";
import {
  applyStoryGraphSourceEdits,
  isStoryGraphSourcePath,
  parseStoryGraphSourceRecord,
} from "../../engine/lib/story-graph-source-edits.mjs";

const base = {
  nodes: [
    { id: "A", kind: "outline", subtype: "arc", label: "Arc cũ", status: "draft", provenance: { sourceFile: "canon/a.md" }, data: { stakes: "cũ" } },
    { id: "B", kind: "character", subtype: "character", label: "Nhân vật B", status: "current", provenance: { sourceFile: "characters/b.md" }, data: {} },
    { id: "C", kind: "canon", subtype: "fact", label: "Canon C", status: "current", provenance: { runtime: true }, data: {} },
  ],
  edges: [
    { id: "base-a-b", kind: "outline_links_canon", from: "A", to: "B", role: "character" },
    { id: "base-b-c", kind: "references", from: "B", to: "C" },
  ],
};

const result = applyStoryGraphSourceEdits(base, [
  {
    schemaVersion: "story-graph-source/v1",
    entity: "node",
    operation: "upsert",
    sourceFile: "story-graph/nodes/A.json",
    node: { id: "A", kind: "outline", subtype: "arc", label: "Arc mới", status: "ready", data: { stakes: "mới" } },
  },
  {
    schemaVersion: "story-graph-source/v1",
    entity: "node",
    operation: "upsert",
    sourceFile: "story-graph/nodes/D.json",
    node: { id: "D", kind: "foreshadow", subtype: "foreshadow", label: "Phục bút D", status: "open", data: { note: "ý định" } },
  },
  {
    schemaVersion: "story-graph-source/v1",
    entity: "node",
    operation: "delete",
    sourceFile: "story-graph/nodes/C.json",
    id: "C",
  },
  {
    schemaVersion: "story-graph-source/v1",
    entity: "edge",
    operation: "delete",
    sourceFile: "story-graph/edges/base-a-b.json",
    id: "base-a-b",
  },
  {
    schemaVersion: "story-graph-source/v1",
    entity: "edge",
    operation: "upsert",
    sourceFile: "story-graph/edges/a-d.json",
    edge: {
      id: "a-d", kind: "foreshadow_outline_placement", from: "D", to: "A",
      context: true, symmetric: true, activeFromChapter: 220, data: { note: "metadata phải được giữ" }
    },
  },
]);

assert.equal(result.nodes.find((node) => node.id === "A")?.label, "Arc mới");
assert.equal(result.nodes.find((node) => node.id === "A")?.data.stakes, "mới");
assert.equal(result.nodes.find((node) => node.id === "A")?.provenance.sourceFile, "canon/a.md");
assert.equal(result.nodes.find((node) => node.id === "A")?.provenance.editorSourceFile, "story-graph/nodes/A.json");
assert.ok(result.nodes.some((node) => node.id === "D"));
assert.ok(!result.nodes.some((node) => node.id === "C"));
assert.ok(!result.edges.some((edge) => edge.id === "base-a-b"));
assert.ok(!result.edges.some((edge) => edge.id === "base-b-c"), "xóa node phải loại cạnh incident");
const editedEdge=result.edges.find((edge) => edge.kind === "foreshadow_outline_placement" && edge.from === "D" && edge.to === "A");
assert.ok(editedEdge && editedEdge.from === "D" && editedEdge.to === "A");
assert.equal(editedEdge.context,true,"source edge phải giữ cờ context");
assert.equal(editedEdge.symmetric,true,"source edge phải giữ metadata mở rộng");
assert.equal(editedEdge.activeFromChapter,220,"source edge phải giữ mốc chương");
assert.equal(editedEdge.data?.note,"metadata phải được giữ");

assert.throws(
  () => applyStoryGraphSourceEdits(base, [{
    schemaVersion: "story-graph-source/v1",
    entity: "edge",
    operation: "upsert",
    sourceFile: "story-graph/edges/broken.json",
    edge: { id: "broken", kind: "references", from: "A", to: "MISSING" },
  }]),
  /STORY_GRAPH_EDGE_TARGET_NOT_FOUND/,
);
assert.throws(
  () => applyStoryGraphSourceEdits(base, [{
    schemaVersion: "story-graph-source/v1",
    entity: "edge",
    operation: "upsert",
    sourceFile: "story-graph/edges/self.json",
    edge: { id: "self", kind: "references", from: "A", to: "A" },
  }]),
  /STORY_GRAPH_SELF_EDGE_FORBIDDEN/,
);
assert.doesNotThrow(() => applyStoryGraphSourceEdits({
  nodes: base.nodes,
  edges: [{ id: "runtime-optional", kind: "record_describes_chapter", from: "A", to: "CHAPTER-9999", optionalTarget: true }],
}, []), "base projection tự xử lý optional target sau source edit layer");
const cascade = applyStoryGraphSourceEdits(base, [
  { schemaVersion: "story-graph-source/v1", entity: "node", operation: "delete", sourceFile: "story-graph/nodes/B.json", id: "B" },
  { schemaVersion: "story-graph-source/v1", entity: "edge", operation: "upsert", sourceFile: "story-graph/edges/b-a.json", edge: { id: "b-a", kind: "references", from: "B", to: "A" } },
]);
assert.ok(!cascade.edges.some((edge) => edge.id === "b-a"), "node tombstone phải thắng source edge upsert còn sót lại");

assert.equal(isStoryGraphSourcePath("story-graph/nodes/A.json"), true);
assert.equal(isStoryGraphSourcePath("canon/a.json"), false);
assert.deepEqual(
  parseStoryGraphSourceRecord("story-graph/edges/a-d.json", JSON.stringify({
    schemaVersion: "story-graph-source/v1",
    entity: "edge",
    operation: "upsert",
    edge: { id: "a-d", kind: "references", from: "A", to: "D" },
  })).sourceFile,
  "story-graph/edges/a-d.json",
);
assert.throws(
  () => parseStoryGraphSourceRecord("story-graph/nodes/bad.json", "{}"),
  /STORY_GRAPH_SOURCE_SCHEMA_INVALID/,
);

console.log(JSON.stringify({ ok: true, contract: "story-graph-source-edits" }, null, 2));
