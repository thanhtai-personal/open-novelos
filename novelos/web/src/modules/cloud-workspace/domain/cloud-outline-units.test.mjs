import assert from "node:assert/strict";
import test from "node:test";
import { parseCloudOutlineUnitsDraft } from "./cloud-outline-units.mjs";

test("outline editor accepts stable hierarchical units and normalizes sibling ordering", () => {
  const result = parseCloudOutlineUnitsDraft(JSON.stringify([
    { stableId: "phase-2", type: "PHASE", title: "Second", order: 2, parentId: "arc-1" },
    { stableId: "arc-1", type: "ARC", title: "Arc", order: 1, parentId: null },
    { stableId: "phase-1", type: "PHASE", title: "First", order: 1, parentId: "arc-1" },
  ]));

  assert.equal(result.error, null);
  assert.deepEqual(result.units.map((unit) => unit.stableId), ["arc-1", "phase-1", "phase-2"]);
});

test("outline editor rejects malformed hierarchy, IDs, orders, and empty outlines", () => {
  for (const value of [
    [],
    [{ type: "ARC", title: "No stable id", order: 1 }],
    [
      { stableId: "arc-1", type: "ARC", title: "Arc", order: 1, parentId: "arc-2" },
      { stableId: "arc-2", type: "ARC", title: "Arc", order: 1, parentId: "arc-1" },
    ],
  ]) {
    assert.equal(parseCloudOutlineUnitsDraft(JSON.stringify(value)).units, null);
  }
});
