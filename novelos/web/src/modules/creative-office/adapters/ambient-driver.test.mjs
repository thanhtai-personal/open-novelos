/**
 * Ambient driver tests (landing showcase).
 *
 * The driver keeps random demo runs alive, replaces terminal ambient runs,
 * resolves author gates with a simulated author (random approve/reject),
 * and spawns spotlight runs on visitor clicks. All timers and randomness
 * are faked here so the whole lifecycle runs in milliseconds.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createWorkflowEngine } from "../domain/workflow-engine.mjs";
import { createWorkflowStore } from "../domain/workflow-store.mjs";
import {
  AUTHOR_DECISION,
  RUN_OUTCOME,
  RUN_STATUS,
  WORKFLOW_KIND,
} from "../domain/workflow-types.mjs";
import {
  AMBIENT_DEFAULTS,
  AMBIENT_SCENARIOS,
  createAmbientDriver,
} from "./ambient-driver.mjs";

/** Minimal fake clock: setTimeout/clearTimeout + manual advance in time order. */
function createFakeClock() {
  let now = 0;
  let nextId = 1;
  const timers = new Map();
  return {
    now: () => now,
    setTimeout: (fn, delayMs) => {
      const id = nextId;
      nextId += 1;
      timers.set(id, { fn, at: now + delayMs });
      return id;
    },
    clearTimeout: (id) => {
      timers.delete(id);
    },
    advance(ms) {
      const end = now + ms;
      for (;;) {
        let earliest = null;
        for (const [id, timer] of timers) {
          if (timer.at <= end && (!earliest || timer.at < earliest.timer.at)) {
            earliest = { id, timer };
          }
        }
        if (!earliest) break;
        timers.delete(earliest.id);
        now = earliest.timer.at;
        earliest.timer.fn();
      }
      now = end;
    },
    pendingCount: () => timers.size,
  };
}

/** Deterministic random cycling through the given values. */
function cyclingRandom(values) {
  let index = 0;
  return () => {
    const value = values[index % values.length];
    index += 1;
    return value;
  };
}

function setup(options = {}) {
  const clock = createFakeClock();
  const engine = createWorkflowEngine({ now: clock.now });
  const store = createWorkflowStore(engine);
  const createdRuns = [];
  engine.subscribe((event, run) => {
    if (event.eventType === "WORKFLOW_CREATED") createdRuns.push(run);
  });
  const driver = createAmbientDriver(engine, store, {
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    random: options.random ?? (() => 0.0),
    config: options.config,
  });
  return { clock, engine, store, driver, createdRuns };
}

test("the ambient pool never contains a blocked-source scenario", () => {
  assert.ok(AMBIENT_SCENARIOS.length > 0);
  for (const scenario of AMBIENT_SCENARIOS) {
    assert.notEqual(scenario.id, "write-blocked-source");
    assert.notEqual(scenario.id, "revise-blocked-source");
  }
});

test("the defaults keep the office busy: three ambient runs, fast refill", () => {
  assert.equal(AMBIENT_DEFAULTS.ambientTarget, 3);
  assert.equal(AMBIENT_DEFAULTS.maxRuns, 6);
  assert.equal(AMBIENT_DEFAULTS.respawnDelayMs, 1500);
});

test("start() spawns the ambient runs, staggered", () => {
  const { clock, driver, createdRuns } = setup();
  driver.start();
  assert.equal(createdRuns.length, 1);
  assert.equal(driver.getLiveCount(), 1);
  clock.advance(1499);
  assert.equal(createdRuns.length, 1);
  clock.advance(1);
  assert.equal(createdRuns.length, 2);
  clock.advance(1500);
  assert.equal(createdRuns.length, 3);
  assert.equal(driver.getAmbientCount(), 3);
  driver.stop();
});

test("a terminal ambient run is replaced after the respawn delay", () => {
  const { clock, engine, driver, createdRuns } = setup({
    random: () => 0.0, // always WRITE / write-standard, always approve
    // A two-run office with a long refill delay keeps this timeline exact.
    config: { ambientTarget: 2, respawnDelayMs: 4000 },
  });
  driver.start();
  clock.advance(1500);
  assert.equal(createdRuns.length, 2);
  // The first run completes at 41.8s (steps) + 2s (gate delay) + 2.6s
  // (save step) = 46.4s; the second run lags 1.5s behind.
  clock.advance(45_000);
  const first = createdRuns[0];
  assert.equal(engine.getRun(first.id).status, RUN_STATUS.COMPLETED);
  assert.equal(engine.getRun(first.id).outcome, RUN_OUTCOME.DELIVERED);
  // A replacement is scheduled, not instant: only the second run is live.
  assert.equal(driver.getLiveCount(), 1);
  // The second run finishes at 47.9s; the refill (4s after the first
  // completion) has not fired yet, so the office is briefly empty.
  clock.advance(3800);
  assert.equal(driver.getLiveCount(), 0);
  // The refill fires at 50.4s and tops the ambient runs back up to target.
  clock.advance(200);
  assert.equal(driver.getLiveCount(), 2);
  assert.equal(driver.getAmbientCount(), 2);
  driver.stop();
});

test("the simulated author approves when the random draw is below the threshold", () => {
  const { clock, engine, driver, createdRuns } = setup({
    random: () => 0.0,
    config: { ambientTarget: 1 },
  });
  driver.start();
  clock.advance(60_000);
  const run = engine.getRun(createdRuns[0].id);
  assert.equal(run.status, RUN_STATUS.COMPLETED);
  assert.equal(run.outcome, RUN_OUTCOME.DELIVERED);
  const decisionEvent = run.events.find(
    (event) => event.eventType === "AUTHOR_DECISION_RECEIVED",
  );
  assert.equal(decisionEvent.payload.decision, AUTHOR_DECISION.APPROVE);
  driver.stop();
});

test("the simulated author rejects when the random draw is above the threshold", () => {
  const { clock, engine, driver, createdRuns } = setup({
    random: () => 0.99,
    config: { ambientTarget: 1 },
  });
  driver.start();
  clock.advance(60_000);
  const run = engine.getRun(createdRuns[0].id);
  assert.equal(run.status, RUN_STATUS.COMPLETED);
  assert.equal(run.outcome, RUN_OUTCOME.REJECTED);
  const decisionEvent = run.events.find(
    (event) => event.eventType === "AUTHOR_DECISION_RECEIVED",
  );
  assert.equal(decisionEvent.payload.decision, AUTHOR_DECISION.REJECT);
  driver.stop();
});

test("a gate decision waits for the simulated reading delay", () => {
  const { clock, engine, driver, createdRuns } = setup({
    random: () => 0.0, // gate delay = min (2000ms), approve
    config: { ambientTarget: 1 },
  });
  driver.start();
  // Write-standard reaches the gate at ~41.8s.
  clock.advance(41_800);
  const run = engine.getRun(createdRuns[0].id);
  assert.equal(run.status, RUN_STATUS.WAITING_AUTHOR);
  clock.advance(1999);
  assert.equal(engine.getRun(createdRuns[0].id).status, RUN_STATUS.WAITING_AUTHOR);
  clock.advance(1);
  assert.notEqual(engine.getRun(createdRuns[0].id).status, RUN_STATUS.WAITING_AUTHOR);
  driver.stop();
});

test("spawnSpotlight starts a run of the chosen kind and tracks it as the spotlight", () => {
  const { driver, createdRuns } = setup({ config: { ambientTarget: 1 } });
  driver.start();
  const first = driver.spawnSpotlight(WORKFLOW_KIND.REVISE);
  assert.ok(first);
  assert.equal(first.taskType, WORKFLOW_KIND.REVISE);
  assert.equal(driver.getSpotlightRunId(), first.id);
  assert.equal(driver.getLiveCount(), 2);
  const second = driver.spawnSpotlight(WORKFLOW_KIND.OUTLINE);
  assert.ok(second);
  assert.equal(second.taskType, WORKFLOW_KIND.OUTLINE);
  // The newest spotlight wins; the older spotlight run keeps running.
  assert.equal(driver.getSpotlightRunId(), second.id);
  assert.equal(driver.getLiveCount(), 3);
  assert.equal(createdRuns.length, 3);
  driver.stop();
});

test("spawnSpotlight respects the total run cap", () => {
  const { clock, driver } = setup({
    config: { ambientTarget: 2, maxRuns: 3 },
  });
  driver.start();
  // Advance past the stagger so both ambient runs are live first.
  clock.advance(1500);
  assert.equal(driver.getLiveCount(), 2);
  assert.equal(driver.spawnSpotlight(WORKFLOW_KIND.WRITE)?.taskType, WORKFLOW_KIND.WRITE);
  assert.equal(driver.getLiveCount(), 3);
  assert.equal(driver.spawnSpotlight(WORKFLOW_KIND.REVISE), null);
  assert.equal(driver.getLiveCount(), 3);
  driver.stop();
});

test("canSpawnSpotlight predicts the cap (the jump plays only when a run fits)", () => {
  const { clock, driver } = setup({
    config: { ambientTarget: 2, maxRuns: 3 },
  });
  assert.equal(driver.canSpawnSpotlight(), false, "not started yet");
  driver.start();
  clock.advance(1500);
  assert.equal(driver.getLiveCount(), 2);
  assert.equal(driver.canSpawnSpotlight(), true);
  driver.spawnSpotlight(WORKFLOW_KIND.WRITE);
  assert.equal(driver.getLiveCount(), 3);
  assert.equal(driver.canSpawnSpotlight(), false, "at the cap");
  driver.stop();
  assert.equal(driver.canSpawnSpotlight(), false, "stopped");
});

test("many ambient runs never pick a blocked-source scenario", () => {
  const values = Array.from({ length: 100 }, (_, i) => i / 100);
  const { clock, driver, createdRuns } = setup({
    random: cyclingRandom(values),
    config: { ambientTarget: 2, respawnDelayMs: 100 },
  });
  driver.start();
  // ~10 minutes of fake time: dozens of runs across all kinds.
  clock.advance(600_000);
  assert.ok(createdRuns.length >= 10, `expected many runs, got ${createdRuns.length}`);
  for (const run of createdRuns) {
    assert.notEqual(run.scenarioId, "write-blocked-source");
    assert.notEqual(run.scenarioId, "revise-blocked-source");
  }
  const kinds = new Set(createdRuns.map((run) => run.taskType));
  assert.ok(kinds.size >= 2, "ambient runs should span more than one kind");
  driver.stop();
});

test("stop() freezes the showcase: no new runs, no late gate decisions", () => {
  const { clock, engine, driver, createdRuns } = setup({
    random: () => 0.0,
    config: { ambientTarget: 1 },
  });
  driver.start();
  clock.advance(41_800);
  const run = engine.getRun(createdRuns[0].id);
  assert.equal(run.status, RUN_STATUS.WAITING_AUTHOR);
  driver.stop();
  assert.equal(driver.getLiveCount(), 0);
  assert.equal(driver.getSpotlightRunId(), null);
  const createdBefore = createdRuns.length;
  clock.advance(120_000);
  assert.equal(createdRuns.length, createdBefore);
  assert.equal(engine.getRun(run.id).status, RUN_STATUS.WAITING_AUTHOR);
  assert.equal(driver.spawnSpotlight(WORKFLOW_KIND.WRITE), null);
});
