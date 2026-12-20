import assert from "node:assert/strict";
import test from "node:test";
import {
  OUTLINE_LEVEL_GAP_Y,
  OUTLINE_NODE_GAP_X,
  outlineResolutionCounts,
  outlineResolutionLabel,
  outlineResolutionLevel,
  outlineResolutionRows,
  outlineResolutionSections,
} from "./outlineResolution.mjs";

function outline(id, data = {}) {
  return { id, kind: "outline", subtype: "outline", label: id, status: "ACTIVE", data };
}

test("uses semantic resolution metadata instead of graph nesting", () => {
  const nodes = [
    outline("l7", { resolutionLevel: 7, parentId: "l6" }),
    outline("l6", { resolutionName: "deep_refinement", parentId: "l5" }),
    outline("l5", { resolutionLevel: 5, parentId: "l1" }),
    outline("l1", { resolutionLevel: 1 }),
    outline("l2", { resolutionName: "major_arcs", parentId: "l1" }),
    outline("l3", { resolutionName: "event-sequences", parentId: "l2" }),
    outline("l4", { resolutionLevel: "L4", parentId: "l3" }),
    outline("l7-text", { resolutionLevel: "L7", parentId: "l6" }),
  ];
  const rows = outlineResolutionRows(nodes);
  assert.deepEqual(rows.levels.map(({ level, nodes: members }) => [level, members.map((node) => node.id)]), [
    [1, ["l1"]], [2, ["l2"]], [3, ["l3"]], [4, ["l4"]], [5, ["l5"]], [6, ["l6"]], [7, ["l7", "l7-text"]],
  ]);
});

test("does not guess a level from graph parent depth or generic outline subtype", () => {
  const node = outline("legacy-child", { parentId: "legacy-root" });
  assert.equal(outlineResolutionLevel(node), null);
  assert.deepEqual(outlineResolutionRows([outline("legacy-root"), node]).unclassified.map((row) => row.id), ["legacy-child", "legacy-root"]);
  assert.equal(outlineResolutionLevel(outline("ambiguous", { outlineLevel: 3 })), null);
  assert.equal(outlineResolutionLevel(outline("ambiguous-resolution", { resolution: "major_arcs" })), null);
});

test("reports exact per-level counts and an explicit unclassified count", () => {
  const summary = outlineResolutionCounts([
    outline("a", { resolutionLevel: 1 }),
    outline("b", { resolutionName: "major_arcs" }),
    outline("c", { resolutionLevel: 2 }),
    outline("unknown"),
    { ...outline("chapter", { resolutionLevel: 4 }), kind: "chapter" },
  ]);
  assert.deepEqual(summary, { counts: [1, 2, 0, 0, 0, 0, 0], extended: 0, unclassified: 1, populatedLevels: 2 });
  assert.equal(outlineResolutionLabel(outline("a", { resolutionLevel: 1 })), "L1 · Định hướng lớn");
  assert.equal(outlineResolutionLabel(outline("e", { resolutionLevel: 5 })), "L5 · Tinh luyện 5");
});

test("wraps crowded semantic levels into readable subrows while preserving L1-L7 lanes", () => {
  const nodes = [
    ...Array.from({ length: 8 }, (_, index) => outline(`l1-${index}`, { resolutionLevel: 1 })),
    outline("l3", { resolutionLevel: 3 }),
  ];
  const layout = outlineResolutionSections(nodes);

  assert.deepEqual(layout.sections.map(({ level, top, rowCount, count }) => [level, top, rowCount, count]), [
    [1, 0, 3, 8],
    [2, 810, 1, 0],
    [3, 1080, 1, 1],
    [4, 1350, 1, 0],
    [5, 1620, 1, 0],
    [6, 1890, 1, 0],
    [7, 2160, 1, 0],
  ]);
  assert.deepEqual(layout.unclassified, []);
});

test("leaves generous horizontal and vertical lanes for routing semantic edges", () => {
  assert.equal(OUTLINE_NODE_GAP_X, 144);
  assert.equal(OUTLINE_LEVEL_GAP_Y, 270);
});
