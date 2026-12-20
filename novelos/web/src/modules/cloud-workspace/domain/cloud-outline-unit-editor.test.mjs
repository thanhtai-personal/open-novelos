import assert from "node:assert/strict";
import test from "node:test";
import {
  addOutlineUnit,
  addOutlineUnitReference,
  removeOutlineUnit,
  removeOutlineUnitReference,
  updateOutlineUnitReference,
  updateOutlineUnit,
} from "./cloud-outline-unit-editor.mjs";

test("adds a stable unit at the next sibling order under the selected parent", () => {
  const units = [
    { stableId: "arc-1", type: "ARC", title: "Arc", order: 1, parentId: null },
    { stableId: "phase-1", type: "PHASE", title: "Phase", order: 1, parentId: "arc-1" },
  ];
  const added = addOutlineUnit(units, "arc-1", () => "phase-2");

  assert.equal(added[2].stableId, "phase-2");
  assert.equal(added[2].parentId, "arc-1");
  assert.equal(added[2].order, 2);
  assert.equal(units.length, 2);
});

test("updates editable fields without replacing identity or dropping metadata", () => {
  const unit = {
    stableId: "phase-1",
    type: "PHASE",
    title: "Before",
    order: 1,
    parentId: null,
    references: [{ type: "CHARACTER", id: "char-1" }],
  };
  const updated = updateOutlineUnit([unit], "phase-1", { title: "After" });

  assert.deepEqual(updated[0], { ...unit, title: "After" });
});

test("adds, edits, and removes typed node references without changing other unit data", () => {
  const units = [{
    stableId: "phase-1",
    type: "PHASE",
    title: "Encounter",
    order: 1,
    references: [{ type: "CHARACTER", id: "character:linh" }],
  }];
  const withReference = addOutlineUnitReference(units, "phase-1");
  assert.deepEqual(withReference[0].references, [
    { type: "CHARACTER", id: "character:linh" },
    { type: "", id: "" },
  ]);
  const updated = updateOutlineUnitReference(withReference, "phase-1", 1, { id: "event:meeting" });
  assert.equal(updated[0].references[1].id, "event:meeting");
  const removed = removeOutlineUnitReference(updated, "phase-1", 0);
  assert.deepEqual(removed[0].references, [{ type: "", id: "event:meeting" }]);
  assert.equal(units[0].references.length, 1);
});

test("removes a unit, promotes its children at its parent level, and compacts sibling order", () => {
  const units = [
    { stableId: "arc-1", type: "ARC", title: "Arc", order: 1, parentId: null },
    { stableId: "phase-before", type: "PHASE", title: "Before", order: 1, parentId: "arc-1" },
    { stableId: "phase-1", type: "PHASE", title: "Phase", order: 2, parentId: "arc-1" },
    { stableId: "phase-after", type: "PHASE", title: "After", order: 3, parentId: "arc-1" },
    { stableId: "beat-1", type: "BEAT", title: "Beat", order: 1, parentId: "phase-1" },
    { stableId: "beat-2", type: "BEAT", title: "Beat 2", order: 2, parentId: "phase-1" },
  ];
  const remaining = removeOutlineUnit(units, "phase-1");

  assert.equal(remaining.some((unit) => unit.stableId === "phase-1"), false);
  assert.equal(remaining.find((unit) => unit.stableId === "beat-1").parentId, "arc-1");
  assert.equal(remaining.find((unit) => unit.stableId === "beat-2").parentId, "arc-1");
  assert.deepEqual(
    remaining
      .filter((unit) => unit.parentId === "arc-1")
      .sort((left, right) => left.order - right.order)
      .map((unit) => [unit.stableId, unit.order]),
    [["phase-before", 1], ["beat-1", 2], ["beat-2", 3], ["phase-after", 4]],
  );
});
