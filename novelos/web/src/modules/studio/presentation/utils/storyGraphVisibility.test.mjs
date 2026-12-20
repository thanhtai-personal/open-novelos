import assert from "node:assert/strict";
import test from "node:test";
import {
  selectChapterScreenNodes,
  selectOutlineScreenNodes,
} from "./storyGraphVisibility.mjs";

function node(id, kind) {
  return { id, kind, subtype: "", label: id, status: "active", provenance: {}, data: {} };
}

function edge(id, from, to, kind = "relates_to") {
  return { id, from, to, kind };
}

test("màn Dàn ý mặc định chỉ hiển thị outline", () => {
  const nodes = [node("outline-1", "outline"), node("character-1", "character"), node("chapter-1", "chapter")];

  const visible = selectOutlineScreenNodes(nodes, [], {
    activeNodeId: null,
    kind: "outline",
    query: "",
    status: "all",
  });

  assert.deepEqual(visible.map((item) => item.id), ["outline-1"]);
});

test("Dàn ý ẩn node deprecated/superseded kể cả khi status filter là all hoặc node đang active", () => {
  const nodes = [
    node("outline-current", "outline"),
    { ...node("outline-deprecated", "outline"), status: "DEPRECATED" },
    { ...node("outline-superseded", "outline"), status: "SUPERSEDED" },
  ];
  const edges = [edge("e1", "outline-current", "outline-superseded", "outline_parent")];

  const visible = selectOutlineScreenNodes(nodes, edges, {
    activeNodeId: "outline-superseded",
    kind: "outline",
    query: "",
    status: "all",
  });

  assert.deepEqual(visible.map((item) => item.id), ["outline-current"]);
});

test("outline active mở rộng đúng các node có quan hệ trực tiếp", () => {
  const nodes = [
    node("outline-1", "outline"),
    node("outline-2", "outline"),
    node("character-1", "character"),
    node("world-1", "world"),
    node("chapter-1", "chapter"),
  ];
  const edges = [
    edge("e1", "outline-1", "character-1"),
    edge("e2", "world-1", "outline-1"),
    edge("e3", "outline-2", "chapter-1"),
  ];

  const visible = selectOutlineScreenNodes(nodes, edges, {
    activeNodeId: "outline-1",
    kind: "outline",
    query: "",
    status: "all",
  });

  assert.deepEqual(visible.map((item) => item.id), ["outline-1", "outline-2", "character-1", "world-1"]);
});

test("node quan hệ khi được active không biến mất vì filter outline", () => {
  const nodes = [node("outline-1", "outline"), node("character-1", "character")];

  const visible = selectOutlineScreenNodes(nodes, [edge("e1", "outline-1", "character-1")], {
    activeNodeId: "character-1",
    kind: "outline",
    query: "",
    status: "all",
  });

  assert.deepEqual(visible.map((item) => item.id), ["outline-1", "character-1"]);
});

test("màn Chương giới hạn cửa sổ mặc định và chỉ mở rộng quanh chapter active", () => {
  const chapters = Array.from({ length: 40 }, (_, index) => node(`chapter-${index + 1}`, "chapter"));
  const nodes = [...chapters, node("outline-1", "outline"), node("outline-2", "outline")];
  const edges = [
    edge("e1", "chapter-1", "outline-1"),
    edge("e2", "chapter-31", "outline-2"),
  ];

  const visible = selectChapterScreenNodes(nodes, edges, chapters.map((item) => item.id), "chapter-1", 30);

  assert.equal(visible.filter((item) => item.kind === "chapter").length, 30);
  assert.equal(visible.some((item) => item.id === "outline-1"), true);
  assert.equal(visible.some((item) => item.id === "outline-2"), false);
  assert.equal(visible.some((item) => item.id === "chapter-31"), false);
});

test("chapter active ngoài cửa sổ vẫn được giữ cùng neighborhood", () => {
  const chapters = Array.from({ length: 40 }, (_, index) => node(`chapter-${index + 1}`, "chapter"));
  const nodes = [...chapters, node("outline-2", "outline")];
  const edges = [edge("e1", "chapter-31", "outline-2")];

  const visible = selectChapterScreenNodes(nodes, edges, chapters.map((item) => item.id), "chapter-31", 30);

  assert.equal(visible.some((item) => item.id === "chapter-31"), true);
  assert.equal(visible.some((item) => item.id === "outline-2"), true);
});
