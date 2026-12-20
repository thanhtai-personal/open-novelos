import { test } from "node:test";
import { strict as assert } from "node:assert";
import { selectLinkedWritingContext } from "./linked-writing-context.mjs";
const node = (id, kind, extra = {}) => ({ id, kind, label: id, status: "CURRENT", data: {}, provenance: {}, ...extra });
const graph = {
  nodes: [node("CHAPTER-0007", "chapter"), node("CHAPTER-0008", "chapter"),
    node("o7", "outline"), node("c7", "canon", { data: { summary: "Evidence", ownerSource: "canon/7.md" } }),
    node("motif7", "motif"), node("skill7", "skill"), node("other", "canon"),
    node("old", "canon", { status: "SUPERSEDED" })],
  edges: [
    { kind: "chapter_uses_outline", from: "CHAPTER-0007", to: "o7" },
    { kind: "outline_links_canon", from: "o7", to: "c7" },
    { kind: "outline_uses_resource", from: "o7", to: "motif7" },
    { kind: "outline_uses_resource", from: "o7", to: "skill7" },
    { kind: "outline_links_canon", from: "o7", to: "old" },
    { kind: "chapter_uses_canon", from: "CHAPTER-0008", to: "other" },
  ],
};
test("only explicit edges for the selected chapter and linked outline", () => {
  const value = selectLinkedWritingContext({ graph, chapterNumber: 7 });
  assert.deepEqual(value.items.map((x) => x.id), ["o7", "c7", "motif7", "skill7"]);
  assert.deepEqual(value.items[1].sourcePaths, ["canon/7.md"]);
  assert.equal(value.items[1].summary, "Evidence");
});
test("unrelated nodes are never offered as linked context", () => {
  const value = selectLinkedWritingContext({ graph, chapterNumber: 11 });
  assert.equal(value.chapterMatched, false);
  assert.deepEqual(value.items, []);
});
test("explicit plan references can anchor linked resources even without chapter node", () => {
  const value = selectLinkedWritingContext({ graph, chapterNumber: 11, outlineNodeIds: ["o7", "missing"] });
  assert.deepEqual(value.items.map((x) => x.id), ["o7", "c7", "motif7", "skill7"]);
  assert.equal(value.items[0].origin, "plan");
});
test("unknown graph does not mean zero links", () => {
  assert.equal(selectLinkedWritingContext({ graph: null, chapterNumber: 7 }).available, false);
});
test("selected sourceRef wins over two chapter nodes with the same ordinal", () => {
  const two = { nodes: [
    node("a", "chapter", { data: { chapterNumber: 7, sourceRef: "manuscript/drafts/a.md" } }),
    node("b", "chapter", { data: { chapterNumber: 7, sourceRef: "manuscript/drafts/b.md" } }),
    node("canon-a", "canon"), node("canon-b", "canon")],
    edges: [{ kind: "chapter_uses_canon", from: "a", to: "canon-a" },
      { kind: "chapter_uses_canon", from: "b", to: "canon-b" }] };
  const selected = selectLinkedWritingContext({ graph: two, chapterNumber: 7, chapterSourceRef: "manuscript/drafts/b.md" });
  assert.deepEqual(selected.items.map((item) => item.id), ["canon-b"]);
});
test("sourceRef and syncId allow nonstandard chapter node ids", () => {
  const cloud = { nodes: [
    node("cloud-3", "chapter", { data: { sourceRef: "manuscript/drafts/test.md", syncId: "abc" } }),
    node("canon1", "canon")],
    edges: [{ kind: "chapter_uses_canon", from: "cloud-3", to: "canon1" }] };
  assert.deepEqual(selectLinkedWritingContext({ graph: cloud, chapterNumber: 0, chapterSourceRef: "manuscript/drafts/test.md" }).items.map((x) => x.id), ["canon1"]);
  assert.deepEqual(selectLinkedWritingContext({ graph: cloud, chapterNumber: 0, chapterSyncId: "abc" }).items.map((x) => x.id), ["canon1"]);
});
