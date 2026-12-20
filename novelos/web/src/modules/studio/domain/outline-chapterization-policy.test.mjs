import assert from "node:assert/strict";
import test from "node:test";
import { planOutlineChapterization } from "./outline-chapterization-policy.mjs";

test("does not offer deprecated or superseded outlines for chapterization", () => {
  const graph = {
    nodes: [
      { id: "old-deprecated", kind: "outline", status: "DEPRECATED", data: {} },
      { id: "old-superseded", kind: "outline", status: "SUPERSEDED", data: {} },
      { id: "current", kind: "outline", status: "DRAFT_REVIEW", data: {} },
    ],
    linkedLists: { outline: [{ nodeIds: ["old-deprecated", "old-superseded", "current"] }] },
    issues: [],
  };

  const plan = planOutlineChapterization(graph);

  assert.deepEqual(plan.eligibleNodeIds, ["current"]);
});
