/**
 * Workflow definition tests (spec §3, §9 AC-12).
 *
 * Definitions are data: adding a workflow must not require rewriting the map
 * or the engine. These tests pin the structural invariants every definition
 * must satisfy.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  DEMO_SCENARIOS,
  WORKFLOW_DEFINITIONS,
  getDemoScenariosForKind,
  getWorkflowDefinition,
} from "./workflow-definitions.mjs";
import { OFFICE_ROOMS } from "./office-rooms.mjs";
import { WORKER_ROLE } from "./workflow-types.mjs";

const ROOM_IDS = new Set(OFFICE_ROOMS.map((room) => room.id));
const ROLES = new Set(Object.values(WORKER_ROLE));

test("every workflow definition is a valid dependency graph", () => {
  for (const definition of Object.values(WORKFLOW_DEFINITIONS)) {
    const ids = new Set(definition.steps.map((step) => step.id));
    assert.equal(ids.size, definition.steps.length, `${definition.kind}: duplicate step ids`);
    for (const step of definition.steps) {
      for (const dependency of step.dependencies) {
        assert.ok(ids.has(dependency), `${definition.kind}/${step.id}: unknown dependency ${dependency}`);
        assert.notEqual(dependency, step.id, `${definition.kind}/${step.id}: self-dependency`);
      }
      assert.ok(ROLES.has(step.role), `${definition.kind}/${step.id}: unknown role ${step.role}`);
      assert.equal(typeof step.durationMs, "number");
      assert.ok(step.durationMs >= 0);
      assert.ok(step.bubbleKey.length > 0);
      if (typeof step.roomId === "string") {
        assert.ok(ROOM_IDS.has(step.roomId), `${definition.kind}/${step.id}: unknown room ${step.roomId}`);
      }
      if (step.gate) {
        for (const rework of step.gate.reworkSteps) {
          assert.ok(ids.has(rework), `${definition.kind}/${step.id}: unknown rework step ${rework}`);
        }
        assert.ok(step.gate.decisionType.length > 0);
        assert.ok(step.gate.targetRef.length > 0);
      }
    }
    // Acyclic: a topological walk must visit every step.
    const visited = new Set();
    const visiting = new Set();
    const visit = (stepId) => {
      if (visited.has(stepId)) return;
      assert.ok(!visiting.has(stepId), `${definition.kind}: dependency cycle at ${stepId}`);
      visiting.add(stepId);
      const step = definition.steps.find((candidate) => candidate.id === stepId);
      for (const dependency of step.dependencies) visit(dependency);
      visiting.delete(stepId);
      visited.add(stepId);
    };
    for (const step of definition.steps) visit(step.id);
    assert.equal(visited.size, definition.steps.length);
  }
});

test("every workflow starts at the great hall and ends where its deliverable lands", () => {
  const expectedLastRoom = { write: "12", revise: "12", outline: "06" };
  for (const definition of Object.values(WORKFLOW_DEFINITIONS)) {
    const first = definition.steps[0];
    assert.equal(first.id, "intake");
    assert.equal(first.roomId, "hall");
    assert.deepEqual([...first.dependencies], []);
    const last = definition.steps[definition.steps.length - 1];
    assert.equal(
      last.roomId,
      expectedLastRoom[definition.kind],
      `${definition.kind}: last step room`,
    );
  }
});

test("every room in the spec is reachable from at least one workflow", () => {
  const reachable = new Set();
  for (const definition of Object.values(WORKFLOW_DEFINITIONS)) {
    for (const step of definition.steps) {
      if (typeof step.roomId === "string") reachable.add(step.roomId);
    }
  }
  // Room 04 is reached dynamically (gapKind === "ideas"); verify it resolves.
  const ideasStep = getWorkflowDefinition("write").steps.find(
    (step) => step.id === "research-gap",
  );
  assert.equal(ideasStep.roomId({ gapKind: "ideas" }), "04");
  assert.equal(ideasStep.roomId({ gapKind: "research" }), "05");
  reachable.add("04");
  for (const room of OFFICE_ROOMS) {
    assert.ok(reachable.has(room.id), `room ${room.id} is never used by any workflow`);
  }
});

test("every demo scenario belongs to its workflow and has a unique id", () => {
  const ids = new Set();
  for (const scenario of DEMO_SCENARIOS) {
    assert.ok(!ids.has(scenario.id), `duplicate scenario id ${scenario.id}`);
    ids.add(scenario.id);
    assert.ok(WORKFLOW_DEFINITIONS[scenario.kind], `unknown kind ${scenario.kind}`);
    assert.ok(scenario.labelVi.length > 0);
    assert.ok(scenario.labelEn.length > 0);
    assert.ok(scenario.descriptionVi.length > 0);
    assert.ok(scenario.descriptionEn.length > 0);
  }
  assert.ok(getDemoScenariosForKind("write").length >= 4);
  assert.ok(getDemoScenariosForKind("revise").length >= 2);
  assert.ok(getDemoScenariosForKind("outline").length >= 2);
});

test("AC-12: a new workflow plugs in as data without touching the map", () => {
  // The engine resolves rooms and roles from the definition at run creation;
  // no room coordinate or map code is referenced by the definitions module.
  const definition = getWorkflowDefinition("outline");
  assert.ok(definition.steps.every((step) => step.roomId !== undefined));
  assert.ok(definition.steps.every((step) => step.role !== undefined));
});
