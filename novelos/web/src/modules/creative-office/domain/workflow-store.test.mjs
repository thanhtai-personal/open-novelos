/**
 * Bubble text, store and demo-runner tests (spec §4.3, §6.1, §7 playback).
 */
import assert from "node:assert/strict";
import test from "node:test";
import { bubbleKeyForStep, resolveBubbleText } from "./bubble-text.mjs";
import { createWorkflowEngine } from "./workflow-engine.mjs";
import { createWorkflowStore } from "./workflow-store.mjs";
import { AUTHOR_DECISION, RUN_STATUS, STEP_STATUS, WORKER_DISPLAY_STATUS } from "./workflow-types.mjs";
import { createDemoRunner } from "../adapters/demo-workflow-adapter.mjs";

test("AC-06: bubble text is mapped from state, in Vietnamese and English", () => {
  assert.equal(resolveBubbleText("write-prose.RUNNING", "vi"), "Đang sáng tác");
  assert.equal(resolveBubbleText("write-prose.RUNNING", "en"), "Writing the draft");
  assert.equal(resolveBubbleText("author-review.WAITING", "vi"), "Chờ tác giả duyệt");
  assert.equal(resolveBubbleText("read-previous.RUNNING", "vi"), "Đang đọc chương trước");
  assert.equal(resolveBubbleText("no-such-key", "vi"), null);
  assert.equal(bubbleKeyForStep("write-prose", STEP_STATUS.RUNNING), "write-prose.RUNNING");
  assert.equal(bubbleKeyForStep("write-prose", STEP_STATUS.BLOCKED), "generic.BLOCKED");
  assert.equal(bubbleKeyForStep("unknown-stage", WORKER_DISPLAY_STATUS.IDLE), "generic.IDLE");
});

test("store mirrors the engine and tracks selection", () => {
  let clock = 5_000;
  const engine = createWorkflowEngine({ now: () => clock });
  const store = createWorkflowStore(engine);
  let notifications = 0;
  store.subscribe(() => {
    notifications += 1;
  });
  assert.equal(store.getSnapshot().run, null);
  const run = engine.createRun("write", "write-clean");
  store.setActiveRun(run.id);
  const snapshot = store.getSnapshot();
  assert.equal(snapshot.run.id, run.id);
  assert.equal(snapshot.run.summary.total, 13);
  assert.ok(notifications >= 2, "engine events + setActiveRun must notify");
  store.selectStep("write-prose");
  assert.equal(store.getSnapshot().selectedStepId, "write-prose");
  store.selectWorker("some-worker");
  assert.equal(store.getSnapshot().selectedWorkerId, "some-worker");
  store.setPaused(true);
  assert.equal(store.getSnapshot().playback.paused, true);
  store.setSpeed(2);
  assert.equal(store.getSnapshot().playback.speed, 2);
  // Snapshots are fresh objects: mutating one cannot corrupt the store.
  snapshot.run.steps[0].status = "MUTATED";
  assert.notEqual(store.getSnapshot().run.steps[0].status, "MUTATED");
});

test("store getSnapshot returns a stable reference while nothing changes", () => {
  const engine = createWorkflowEngine({ now: () => 5_000 });
  const store = createWorkflowStore(engine);
  const first = store.getSnapshot();
  const second = store.getSnapshot();
  assert.equal(first, second, "same reference when nothing changed");
  const run = engine.createRun("write", "write-clean");
  store.setActiveRun(run.id);
  const third = store.getSnapshot();
  assert.notEqual(third, first, "new reference after a change");
  assert.equal(store.getSnapshot(), third, "stable again after the change");
});

/** Deterministic fake timers for the runner (no real waiting in tests). */
function makeFakeTimers() {
  let now = 0;
  let nextId = 1;
  const pending = new Map();
  return {
    now: () => now,
    setTimeout: (fn, ms) => {
      const id = nextId;
      nextId += 1;
      pending.set(id, { fn, at: now + ms });
      return id;
    },
    clearTimeout: (id) => {
      pending.delete(id);
    },
    advanceBy: (ms) => {
      const target = now + ms;
      for (;;) {
        let earliest = null;
        for (const [id, timer] of pending) {
          if (timer.at <= target && (earliest === null || timer.at < earliest.timer.at)) {
            earliest = { id, timer };
          }
        }
        if (!earliest) break;
        pending.delete(earliest.id);
        now = earliest.timer.at;
        earliest.timer.fn();
      }
      now = target;
    },
    pendingCount: () => pending.size,
  };
}

function makeRunner() {
  const timers = makeFakeTimers();
  const engine = createWorkflowEngine({ now: timers.now });
  const store = createWorkflowStore(engine);
  const runner = createDemoRunner(engine, store, {
    setTimeout: timers.setTimeout,
    clearTimeout: timers.clearTimeout,
    now: timers.now,
  });
  return { timers, engine, store, runner };
}

test("runner drives a full run with timers and stops at the author gate", () => {
  const { timers, engine, runner } = makeRunner();
  const run = runner.start("write", "write-clean");
  // write-clean durations before the gate: 2600+2800+4200+4600+5200+4200+3400 = 27000ms.
  timers.advanceBy(60_000);
  const stopped = engine.getRun(run.id);
  assert.equal(stopped.status, RUN_STATUS.WAITING_AUTHOR);
  assert.equal(timers.pendingCount(), 0, "no timer may run while waiting for the author");
  runner.submitAuthorDecision("author-review", AUTHOR_DECISION.APPROVE);
  timers.advanceBy(60_000);
  const finished = engine.getRun(run.id);
  assert.equal(finished.status, RUN_STATUS.COMPLETED);
  assert.equal(finished.outcome, "delivered");
});

test("runner tick() advances one transition at a time without timers", () => {
  const { engine, runner } = makeRunner();
  const run = runner.start("outline", "outline-standard");
  // tick() completes the running step or starts the next ready one.
  let advanced = 0;
  for (let guard = 0; guard < 100; guard += 1) {
    const result = runner.tick();
    if (!result.advanced) break;
    advanced += 1;
  }
  assert.ok(advanced > 0);
  assert.equal(engine.getRun(run.id).status, RUN_STATUS.WAITING_AUTHOR);
  const atGate = runner.tick();
  assert.equal(atGate.advanced, false);
  assert.match(atGate.reason, /author/u);
});

test("runner pause freezes the run; resume continues with the remaining time", () => {
  const { timers, engine, runner } = makeRunner();
  const run = runner.start("write", "write-standard");
  // Intake takes 2600ms. Advance 1000ms, pause, then advance a lot: nothing moves.
  timers.advanceBy(1000);
  runner.pause();
  assert.equal(runner.isPaused(), true);
  timers.advanceBy(60_000);
  let current = engine.getRun(run.id);
  assert.equal(
    current.steps.find((step) => step.id === "intake").status,
    STEP_STATUS.RUNNING,
  );
  // Resume: the remaining ~1600ms finishes intake, then the run continues.
  runner.resume();
  assert.equal(runner.isPaused(), false);
  timers.advanceBy(1700);
  current = engine.getRun(run.id);
  assert.equal(
    current.steps.find((step) => step.id === "intake").status,
    STEP_STATUS.COMPLETED,
  );
});

test("runner speed scales the simulated durations", () => {
  const { timers, engine, runner } = makeRunner();
  const run = runner.start("write", "write-standard");
  runner.setSpeed(2);
  assert.equal(runner.getSpeed(), 2);
  // Intake at 2x takes 1300ms instead of 2600ms.
  timers.advanceBy(1300);
  const current = engine.getRun(run.id);
  assert.equal(
    current.steps.find((step) => step.id === "intake").status,
    STEP_STATUS.COMPLETED,
  );
});

test("runner stops cleanly and a new run replaces the old one", () => {
  const { timers, engine, runner } = makeRunner();
  const first = runner.start("write", "write-standard");
  timers.advanceBy(1000);
  runner.stop();
  assert.equal(runner.getActiveRunId(), null);
  assert.equal(timers.pendingCount(), 0);
  const second = runner.start("revise", "revise-narrow");
  assert.notEqual(second.id, first.id);
  assert.equal(engine.getRun(second.id).taskType, "revise");
});
