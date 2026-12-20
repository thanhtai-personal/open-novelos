/**
 * Workflow Engine tests (spec §9 acceptance criteria, engine level).
 *
 * AC-01 three workflows have distinct routes; AC-02 dependencies gate later
 * steps; AC-03 COMPLETED/SKIPPED/BLOCKED/FAILED are distinct; AC-04 the
 * author gate stops the run; AC-08 no continuity claim without evidence;
 * AC-09 RAW/EDIT/PUBLIC are never confused; AC-11 blockers are observable.
 * AC-05/AC-06/AC-07/AC-10/AC-12 are covered by scene, UI and definition tests.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  AUTHOR_DECISION,
  RUN_OUTCOME,
  RUN_STATUS,
  STEP_STATUS,
  WORKFLOW_EVENT,
} from "./workflow-types.mjs";
import {
  createWorkflowEngine,
  getLifecycleReport,
  getRunSummary,
} from "./workflow-engine.mjs";
import { getWorkflowDefinition } from "./workflow-definitions.mjs";

function makeEngine() {
  let clock = 1_000_000;
  const engine = createWorkflowEngine({ now: () => clock });
  return {
    engine,
    advanceClock: (ms) => {
      clock += ms;
    },
  };
}

function stepOf(run, stepId) {
  return run.steps.find((step) => step.id === stepId);
}

/** Drive a run forward synchronously until it stops (gate, terminal, or stuck). */
function driveToStop(engine, run) {
  for (let guard = 0; guard < 200; guard += 1) {
    const current = engine.getRun(run.id);
    if (
      current.status === RUN_STATUS.WAITING_AUTHOR ||
      current.status === RUN_STATUS.COMPLETED ||
      current.status === RUN_STATUS.BLOCKED ||
      current.status === RUN_STATUS.FAILED
    ) {
      return current;
    }
    const running = engine.getRunningSteps(run.id);
    if (running.length > 0) {
      engine.completeStep(run.id, running[0].id);
      continue;
    }
    const ready = engine.getReadySteps(run.id);
    if (ready.length === 0) return current;
    const started = engine.startStep(run.id, ready[0].id);
    assert.equal(started.started, true, started.reason ?? `start ${ready[0].id}`);
  }
  throw new Error("driveToStop exceeded its guard — possible infinite loop");
}

test("AC-01: the three workflows have distinct routes", () => {
  const kinds = ["write", "revise", "outline"];
  const routes = kinds.map((kind) =>
    getWorkflowDefinition(kind).steps.map((step) => step.id).join(">"),
  );
  assert.equal(new Set(routes).size, 3);
  assert.equal(getWorkflowDefinition("write").steps.length, 13);
  assert.equal(getWorkflowDefinition("revise").steps.length, 9);
  assert.equal(getWorkflowDefinition("outline").steps.length, 9);
  // Each workflow has exactly one author gate.
  for (const kind of kinds) {
    const gates = getWorkflowDefinition(kind).steps.filter((step) => step.gate);
    assert.equal(gates.length, 1, `${kind} should have exactly one author gate`);
  }
});

test("AC-02: a dependency prevents a later step from running early", () => {
  const { engine } = makeEngine();
  const run = engine.createRun("write", "write-standard");
  // write-prose depends on the whole chain; it must not start at creation.
  const early = engine.startStep(run.id, "write-prose");
  assert.equal(early.started, false);
  assert.match(early.reason, /not READY/u);
  assert.equal(stepOf(engine.getRun(run.id), "write-prose").status, STEP_STATUS.PENDING);
  // Completing a step that never ran throws instead of faking progress.
  assert.throws(() => engine.completeStep(run.id, "write-prose"), /Cannot complete/u);
  // Only the intake step is READY at creation.
  assert.deepEqual(
    engine.getReadySteps(run.id).map((step) => step.id),
    ["intake"],
  );
});

test("AC-03: COMPLETED, SKIPPED, BLOCKED and FAILED stay distinct", () => {
  const { engine } = makeEngine();
  const run = engine.createRun("write", "write-clean");
  const stopped = driveToStop(engine, run);
  assert.equal(stopped.status, RUN_STATUS.WAITING_AUTHOR);
  // Valid skips carry a recorded reason.
  for (const stepId of ["research-gap", "scene-plan", "revise", "evaluate"]) {
    const step = stepOf(stopped, stepId);
    assert.equal(step.status, STEP_STATUS.SKIPPED, stepId);
    assert.ok(step.skipReason && step.skipReason.length > 0, `${stepId} needs a reason`);
  }
  // Skipped steps do not block their dependents: the run reached the gate.
  for (const stepId of ["intake", "coordinate", "read-lineage", "read-previous", "write-prose", "critic-diagnose", "narrative-delta"]) {
    assert.equal(stepOf(stopped, stepId).status, STEP_STATUS.COMPLETED, stepId);
  }
  const summary = getRunSummary(stopped);
  assert.equal(summary.completed, 7);
  assert.equal(summary.skipped, 4);
  assert.equal(summary.blocked, 0);
  assert.equal(summary.failed, 0);
});

test("AC-03: a blocked step stops its dependents and the run, observably", () => {
  const { engine } = makeEngine();
  const run = engine.createRun("write", "write-blocked-source");
  const stopped = driveToStop(engine, run);
  assert.equal(stopped.status, RUN_STATUS.BLOCKED);
  const blocked = stepOf(stopped, "read-lineage");
  assert.equal(blocked.status, STEP_STATUS.BLOCKED);
  assert.match(blocked.error, /chapter card/u);
  // Dependents never ran: they stay PENDING, not silently skipped or completed.
  for (const stepId of ["read-previous", "write-prose", "save-raw"]) {
    assert.equal(stepOf(stopped, stepId).status, STEP_STATUS.PENDING, stepId);
  }
  assert.ok(
    stopped.events.some((event) => event.eventType === WORKFLOW_EVENT.STEP_BLOCKED),
    "a STEP_BLOCKED event must be observable",
  );
});

test("AC-03: a failed step fails the run and leaves dependents pending", () => {
  const { engine } = makeEngine();
  const run = engine.createRun("write", "write-standard");
  engine.startStep(run.id, "intake");
  engine.failStep(run.id, "intake", "Intake service unavailable (demo failure).");
  const current = engine.getRun(run.id);
  assert.equal(current.status, RUN_STATUS.FAILED);
  assert.equal(stepOf(current, "intake").status, STEP_STATUS.FAILED);
  assert.equal(stepOf(current, "coordinate").status, STEP_STATUS.PENDING);
  assert.ok(
    current.events.some((event) => event.eventType === WORKFLOW_EVENT.STEP_FAILED),
  );
});

test("AC-04: the author gate stops the run until the author decides", () => {
  const { engine } = makeEngine();
  const run = engine.createRun("write", "write-standard");
  const stopped = driveToStop(engine, run);
  assert.equal(stopped.status, RUN_STATUS.WAITING_AUTHOR);
  const gate = engine.getPendingGate(run.id);
  assert.ok(gate);
  assert.equal(gate.decisionType, "approve-raw");
  assert.equal(gate.targetRef, "CHAPTER_RAW");
  assert.equal(stepOf(stopped, "author-review").status, STEP_STATUS.WAITING);
  assert.equal(stepOf(stopped, "save-raw").status, STEP_STATUS.PENDING);
  assert.ok(
    stopped.events.some(
      (event) => event.eventType === WORKFLOW_EVENT.AUTHOR_REVIEW_REQUIRED,
    ),
  );
  // The gate cannot be completed like a normal step.
  assert.throws(() => engine.completeStep(run.id, "author-review"), /Cannot complete/u);
  // Approve: the run continues to delivery.
  engine.submitAuthorDecision(run.id, "author-review", AUTHOR_DECISION.APPROVE);
  const finished = driveToStop(engine, run);
  assert.equal(finished.status, RUN_STATUS.COMPLETED);
  assert.equal(finished.outcome, RUN_OUTCOME.DELIVERED);
  assert.equal(stepOf(finished, "save-raw").status, STEP_STATUS.COMPLETED);
  assert.ok(
    finished.events.some(
      (event) => event.eventType === WORKFLOW_EVENT.AUTHOR_DECISION_RECEIVED,
    ),
  );
  assert.ok(
    finished.events.some(
      (event) => event.eventType === WORKFLOW_EVENT.WORKFLOW_COMPLETED,
    ),
  );
});

test("AC-04: author rejection ends the run and skips the rest with a reason", () => {
  const { engine } = makeEngine();
  const run = engine.createRun("outline", "outline-standard");
  driveToStop(engine, run);
  engine.submitAuthorDecision(run.id, "author-review", AUTHOR_DECISION.REJECT, "Chưa đúng hướng.");
  const current = engine.getRun(run.id);
  assert.equal(current.status, RUN_STATUS.COMPLETED);
  assert.equal(current.outcome, RUN_OUTCOME.REJECTED);
  for (const stepId of ["re-read-current", "chapterize-decision"]) {
    const step = stepOf(current, stepId);
    assert.equal(step.status, STEP_STATUS.SKIPPED, stepId);
    assert.match(step.skipReason, /từ chối/u);
  }
  assert.equal(current.artifacts.length, 0);
});

test("AC-04: request-changes loops back through the rework steps", () => {
  const { engine } = makeEngine();
  const run = engine.createRun("write", "write-clean");
  driveToStop(engine, run);
  engine.submitAuthorDecision(run.id, "author-review", AUTHOR_DECISION.REQUEST_CHANGES);
  const reworked = engine.getRun(run.id);
  // The author's change request becomes the material finding for the rework pass.
  assert.equal(reworked.scenario.hasMaterialFinding, true);
  assert.equal(stepOf(reworked, "write-prose").status, STEP_STATUS.READY);
  assert.equal(stepOf(reworked, "author-review").status, STEP_STATUS.PENDING);
  assert.equal(reworked.status, RUN_STATUS.RUNNING);
  // Drive the rework pass: revise must run this time (it was skipped before).
  const stoppedAgain = driveToStop(engine, run);
  assert.equal(stoppedAgain.status, RUN_STATUS.WAITING_AUTHOR);
  assert.equal(stepOf(stoppedAgain, "revise").status, STEP_STATUS.COMPLETED);
  assert.equal(stepOf(stoppedAgain, "write-prose").attempts, 2);
  // Approve the second time to finish.
  engine.submitAuthorDecision(run.id, "author-review", AUTHOR_DECISION.APPROVE);
  const finished = driveToStop(engine, run);
  assert.equal(finished.status, RUN_STATUS.COMPLETED);
});

test("AC-04: too many change requests block the gate instead of looping forever", () => {
  const { engine } = makeEngine();
  const run = engine.createRun("outline", "outline-standard");
  for (let attempt = 0; attempt < 4; attempt += 1) {
    driveToStop(engine, run);
    const current = engine.getRun(run.id);
    if (current.status !== RUN_STATUS.WAITING_AUTHOR) break;
    engine.submitAuthorDecision(run.id, "author-review", AUTHOR_DECISION.REQUEST_CHANGES);
  }
  const current = engine.getRun(run.id);
  assert.equal(current.status, RUN_STATUS.BLOCKED);
  assert.equal(stepOf(current, "author-review").status, STEP_STATUS.BLOCKED);
});

test("AC-09: RAW, EDIT and PUBLIC are never confused", () => {
  const { engine } = makeEngine();
  // Write flow saves RAW only; EDIT and PUBLIC stay empty.
  const writeRun = engine.createRun("write", "write-standard");
  driveToStop(engine, writeRun);
  engine.submitAuthorDecision(writeRun.id, "author-review", AUTHOR_DECISION.APPROVE);
  const written = driveToStop(engine, writeRun);
  const writeReport = getLifecycleReport(written);
  assert.equal(writeReport.RAW?.type, "CHAPTER_RAW");
  assert.equal(writeReport.EDIT, null);
  assert.equal(writeReport.PUBLIC, null);

  // A narrow revise on the RAW branch saves a RAW revision.
  const narrowRun = engine.createRun("revise", "revise-narrow");
  driveToStop(engine, narrowRun);
  engine.submitAuthorDecision(narrowRun.id, "author-review", AUTHOR_DECISION.APPROVE);
  const narrowed = driveToStop(engine, narrowRun);
  const narrowReport = getLifecycleReport(narrowed);
  assert.equal(narrowReport.RAW?.type, "CHAPTER_REVISION");
  assert.equal(narrowReport.RAW?.sourceVersion, "RAW@rev3");
  assert.equal(narrowReport.EDIT, null);
  assert.equal(narrowReport.PUBLIC, null);

  // A structural revise on the EDIT branch saves an EDIT revision.
  const structuralRun = engine.createRun("revise", "revise-structural");
  driveToStop(engine, structuralRun);
  engine.submitAuthorDecision(structuralRun.id, "author-review", AUTHOR_DECISION.APPROVE);
  const structured = driveToStop(engine, structuralRun);
  const structuralReport = getLifecycleReport(structured);
  assert.equal(structuralReport.EDIT?.type, "CHAPTER_REVISION");
  assert.equal(structuralReport.RAW, null);
  assert.equal(structuralReport.PUBLIC, null);
});

test("revise: a narrow fix skips the full pipeline; a structural change does not", () => {
  const { engine } = makeEngine();
  const narrow = engine.createRun("revise", "revise-narrow");
  const narrowStopped = driveToStop(engine, narrow);
  assert.equal(stepOf(narrowStopped, "narrow-fix").status, STEP_STATUS.COMPLETED);
  assert.equal(stepOf(narrowStopped, "structural-analysis").status, STEP_STATUS.SKIPPED);
  assert.equal(stepOf(narrowStopped, "revise-structural").status, STEP_STATUS.SKIPPED);
  assert.equal(stepOf(narrowStopped, "continuity-check").status, STEP_STATUS.SKIPPED);

  const structural = engine.createRun("revise", "revise-structural");
  const structuralStopped = driveToStop(engine, structural);
  assert.equal(stepOf(structuralStopped, "narrow-fix").status, STEP_STATUS.SKIPPED);
  assert.equal(stepOf(structuralStopped, "structural-analysis").status, STEP_STATUS.COMPLETED);
  assert.equal(stepOf(structuralStopped, "revise-structural").status, STEP_STATUS.COMPLETED);
  assert.equal(stepOf(structuralStopped, "continuity-check").status, STEP_STATUS.COMPLETED);
});

test("outline: diagnostics are warnings, never blockers", () => {
  const { engine } = makeEngine();
  const run = engine.createRun("outline", "outline-diagnostics");
  const stopped = driveToStop(engine, run);
  const validated = stepOf(stopped, "validate-proposal");
  assert.equal(validated.status, STEP_STATUS.COMPLETED);
  assert.deepEqual([...validated.diagnostics], [
    "EVENT_AS_L2_PHASE",
    "CHAPTERIZATION_TOO_EARLY",
  ]);
  // The run reached the author gate despite the warnings.
  assert.equal(stopped.status, RUN_STATUS.WAITING_AUTHOR);
  // Chapterize stays skipped: branch not deep enough and not requested.
  engine.submitAuthorDecision(run.id, "author-review", AUTHOR_DECISION.APPROVE);
  const finished = driveToStop(engine, run);
  assert.equal(finished.status, RUN_STATUS.COMPLETED);
  assert.equal(stepOf(finished, "chapterize-decision").status, STEP_STATUS.SKIPPED);
});

test("outline: chapterize runs only when requested or the branch is deep enough", () => {
  const { engine } = makeEngine();
  const run = engine.createRun("outline", "outline-chapterize");
  driveToStop(engine, run);
  engine.submitAuthorDecision(run.id, "author-review", AUTHOR_DECISION.APPROVE);
  const finished = driveToStop(engine, run);
  assert.equal(stepOf(finished, "chapterize-decision").status, STEP_STATUS.COMPLETED);
});

test("write: the research room follows the gap kind, not a fixed route", () => {
  const { engine } = makeEngine();
  const research = engine.createRun("write", "write-standard");
  assert.equal(stepOf(research, "research-gap").roomId, "05");
  const ideas = engine.createRun("write", "write-ideas-gap");
  assert.equal(stepOf(ideas, "research-gap").roomId, "04");
});

test("one requester per run walks from room to room", () => {
  const { engine } = makeEngine();
  const run = engine.createRun("write", "write-standard");
  engine.startStep(run.id, "intake");
  let current = engine.getRun(run.id);
  // Exactly one worker: the requester, not one per role.
  assert.equal(current.workers.length, 1);
  const requester = current.workers[0];
  assert.equal(requester.role, "requester");
  assert.equal(requester.id, `${run.id}:requester`);
  assert.equal(requester.currentRoom, "hall");
  assert.equal(requester.previousRoom, "hall");
  assert.equal(requester.status, "RECEIVING");
  engine.completeStep(run.id, "intake");
  engine.startStep(run.id, "coordinate");
  current = engine.getRun(run.id);
  assert.equal(current.workers.length, 1);
  const moved = current.workers[0];
  assert.equal(moved.currentRoom, "02");
  assert.equal(moved.previousRoom, "hall");
  assert.equal(moved.status, "ANALYZING");
  // The step still records its department role (who handles it in the room).
  assert.equal(stepOf(current, "coordinate").role, "coordinator");
  assert.equal(stepOf(current, "coordinate").workerId, `${run.id}:requester`);
});

test("the requester stays the single worker through a whole run", () => {
  const { engine } = makeEngine();
  const run = engine.createRun("write", "write-clean");
  // Drive the full write chain to the gate; every step shares one worker.
  // Skipped steps (no gap, no scene plan, no material finding, no eval) are
  // left alone by the loop's SKIPPED check.
  for (const stepId of [
    "intake",
    "coordinate",
    "read-lineage",
    "read-previous",
    "research-gap",
    "scene-plan",
    "write-prose",
    "critic-diagnose",
    "revise",
    "evaluate",
    "narrative-delta",
  ]) {
    const step = stepOf(engine.getRun(run.id), stepId);
    if (step.status === STEP_STATUS.SKIPPED) continue;
    const started = engine.startStep(run.id, stepId);
    assert.equal(started.started, true, `expected ${stepId} to start`);
    const current = engine.getRun(run.id);
    assert.equal(current.workers.length, 1, "still one worker");
    assert.equal(stepOf(current, stepId).workerId, `${run.id}:requester`);
    engine.completeStep(run.id, stepId);
  }
  // The gate step also belongs to the requester.
  const gated = engine.getRun(run.id);
  assert.equal(stepOf(gated, "author-review").status, STEP_STATUS.WAITING);
  assert.equal(stepOf(gated, "author-review").workerId, `${run.id}:requester`);
  assert.equal(gated.workers.length, 1);
});

test("parallel branches resolve by condition, and a running step cannot restart", () => {
  const { engine } = makeEngine();
  const run = engine.createRun("revise", "revise-structural");
  engine.startStep(run.id, "intake");
  engine.completeStep(run.id, "intake");
  engine.startStep(run.id, "resolve-source");
  engine.completeStep(run.id, "resolve-source");
  engine.startStep(run.id, "scope-intent");
  engine.completeStep(run.id, "scope-intent");
  // The two branches are mutually exclusive by condition: the narrow fix is
  // skipped immediately, the structural analysis becomes READY.
  assert.equal(stepOf(engine.getRun(run.id), "narrow-fix").status, STEP_STATUS.SKIPPED);
  assert.deepEqual(
    engine.getReadySteps(run.id).map((step) => step.id),
    ["structural-analysis"],
  );
  const started = engine.startStep(run.id, "structural-analysis");
  assert.equal(started.started, true);
  engine.completeStep(run.id, "structural-analysis");
  const reviseStarted = engine.startStep(run.id, "revise-structural");
  assert.equal(reviseStarted.started, true);
  // A RUNNING step cannot be started again.
  const again = engine.startStep(run.id, "revise-structural");
  assert.equal(again.started, false);
  assert.match(again.reason, /not READY/u);
});

test("events narrate the whole run in order", () => {
  const { engine } = makeEngine();
  const seen = [];
  engine.subscribe((event) => seen.push(event.eventType));
  const run = engine.createRun("write", "write-clean");
  driveToStop(engine, run);
  engine.submitAuthorDecision(run.id, "author-review", AUTHOR_DECISION.APPROVE);
  driveToStop(engine, run);
  const required = [
    WORKFLOW_EVENT.WORKFLOW_CREATED,
    WORKFLOW_EVENT.STEP_READY,
    WORKFLOW_EVENT.STEP_STARTED,
    WORKFLOW_EVENT.STEP_COMPLETED,
    WORKFLOW_EVENT.STEP_SKIPPED,
    WORKFLOW_EVENT.AUTHOR_REVIEW_REQUIRED,
    WORKFLOW_EVENT.AUTHOR_DECISION_RECEIVED,
    WORKFLOW_EVENT.ARTIFACT_SAVED,
    WORKFLOW_EVENT.WORKFLOW_COMPLETED,
  ];
  for (const eventType of required) {
    assert.ok(seen.includes(eventType), `missing event ${eventType}`);
  }
  assert.equal(seen[0], WORKFLOW_EVENT.WORKFLOW_CREATED);
  assert.equal(seen[seen.length - 1], WORKFLOW_EVENT.WORKFLOW_COMPLETED);
  // Every event carries the run id and a timestamp.
  const finalRun = engine.getRun(run.id);
  for (const event of finalRun.events) {
    assert.equal(event.workflowId, run.id);
    assert.equal(typeof event.timestamp, "number");
  }
});

test("AC-08: continuity is never claimed settled without evidence", () => {
  const { engine } = makeEngine();
  // In the narrow revise, continuity-check is skipped: no continuity evidence exists.
  const run = engine.createRun("revise", "revise-narrow");
  driveToStop(engine, run);
  engine.submitAuthorDecision(run.id, "author-review", AUTHOR_DECISION.APPROVE);
  const finished = driveToStop(engine, run);
  assert.equal(stepOf(finished, "continuity-check").status, STEP_STATUS.SKIPPED);
  assert.ok(
    !finished.events.some(
      (event) =>
        event.eventType === WORKFLOW_EVENT.STEP_COMPLETED &&
        event.stepId === "continuity-check",
    ),
    "no continuity completion may be recorded for a skipped check",
  );
});

test("creating a run with a mismatched scenario throws", () => {
  const { engine } = makeEngine();
  assert.throws(() => engine.createRun("write", "revise-narrow"), /belongs to revise/u);
  assert.throws(() => engine.createRun("write", "no-such-scenario"), /Unknown demo scenario/u);
  assert.throws(() => engine.createRun("no-such-kind", "write-standard"), /Unknown workflow kind/u);
});

test("submitting a decision without a pending gate throws", () => {
  const { engine } = makeEngine();
  const run = engine.createRun("write", "write-standard");
  assert.throws(
    () => engine.submitAuthorDecision(run.id, "author-review", AUTHOR_DECISION.APPROVE),
    /No pending author gate/u,
  );
});
