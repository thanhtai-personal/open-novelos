/**
 * Ambient driver (landing showcase only).
 *
 * Keeps the landing office alive without any visitor input: three random
 * demo runs are always in flight, a terminal ambient run is replaced by a
 * fresh one almost immediately, and the author gate is resolved by a
 * simulated author who approves most of the time and rejects sometimes —
 * so the gate never stalls the showcase and the office always looks busy.
 *
 * A visitor click starts a "spotlight" run of the chosen kind on top of the
 * ambient ones (up to a total cap). The spotlight run is NOT replaced when
 * it ends; the scene renders it brighter than the ambient requesters.
 *
 * This module only drives the Workflow Engine through the demo runner —
 * one runner per live run, because the runner drives a single run. It never
 * touches the scene; the scene learns about runs through engine events and
 * about the spotlight through `getSpotlightRunId()`.
 *
 * All timers and randomness are injectable so the driver is unit-testable
 * with fake timers and a deterministic random source.
 */
import { createDemoRunner } from "./demo-workflow-adapter.mjs";
import {
  DEMO_SCENARIOS,
  getDemoScenariosForKind,
} from "../domain/workflow-definitions.mjs";
import {
  AUTHOR_DECISION,
  RUN_STATUS,
  WORKFLOW_KIND,
} from "../domain/workflow-types.mjs";

export const AMBIENT_DEFAULTS = Object.freeze({
  /** How many random (ambient) runs to keep alive — three keeps the office busy. */
  ambientTarget: 3,
  /** Hard cap on concurrent runs (ambient + spotlight). Clicks past it are ignored. */
  maxRuns: 6,
  /** Delay before refilling after a run ends — short, so a new request appears almost at once. */
  respawnDelayMs: 1500,
  /** Stagger between the initial ambient runs so they do not move in lockstep. */
  staggerMs: 1500,
  /** The simulated author takes a moment to read before deciding. */
  gateDelayMinMs: 2000,
  gateDelayMaxMs: 5000,
  /** P(approve) for the simulated author; the rest is a rejection. */
  approveProbability: 0.8,
});

/**
 * Scenarios that end the run early in a BLOCKED state are kept out of the
 * ambient pool: the showcase should show full workflows, not dead ends.
 * They stay available in the full variant for manual demos.
 */
const BLOCKED_SCENARIO_IDS = new Set(["write-blocked-source", "revise-blocked-source"]);

export const AMBIENT_SCENARIOS = Object.freeze(
  DEMO_SCENARIOS.filter((scenario) => !BLOCKED_SCENARIO_IDS.has(scenario.id)),
);

export function createAmbientDriver(engine, store, options = {}) {
  const setTimeoutFn = options.setTimeout ?? setTimeout;
  const clearTimeoutFn = options.clearTimeout ?? clearTimeout;
  const random = options.random ?? Math.random;
  const config = { ...AMBIENT_DEFAULTS, ...(options.config ?? {}) };

  // runId -> { runner, role: "ambient" | "spotlight", gateTimer }
  const runners = new Map();
  const pendingTimers = new Set();
  let spotlightRunId = null;
  let unsubscribe = null;
  let started = false;
  let refillTimer = null;

  function schedule(fn, delayMs) {
    const timer = setTimeoutFn(() => {
      pendingTimers.delete(timer);
      fn();
    }, delayMs);
    pendingTimers.add(timer);
    return timer;
  }

  function pickKind() {
    const kinds = [WORKFLOW_KIND.WRITE, WORKFLOW_KIND.REVISE, WORKFLOW_KIND.OUTLINE];
    return kinds[Math.floor(random() * kinds.length)];
  }

  function pickScenario(kind) {
    const pool = getDemoScenariosForKind(kind).filter(
      (scenario) => !BLOCKED_SCENARIO_IDS.has(scenario.id),
    );
    return pool[Math.floor(random() * pool.length)];
  }

  function ambientCount() {
    let count = 0;
    for (const entry of runners.values()) {
      if (entry.role === "ambient") count += 1;
    }
    return count;
  }

  function spawn(kind, role) {
    if (runners.size >= config.maxRuns) return null;
    const scenario = pickScenario(kind);
    if (!scenario) return null;
    const runner = createDemoRunner(engine, store, {
      setTimeout: setTimeoutFn,
      clearTimeout: clearTimeoutFn,
    });
    const run = runner.start(kind, scenario.id);
    runners.set(run.id, { runner, role, gateTimer: null });
    if (role === "spotlight") spotlightRunId = run.id;
    return run;
  }

  /** Top the ambient runs back up to the target, respecting the total cap. */
  function refill() {
    refillTimer = null;
    if (!started) return;
    while (ambientCount() < config.ambientTarget && runners.size < config.maxRuns) {
      if (!spawn(pickKind(), "ambient")) break;
    }
  }

  function scheduleRefill() {
    if (refillTimer !== null) return;
    refillTimer = schedule(() => {
      refillTimer = null;
      refill();
    }, config.respawnDelayMs);
  }

  function scheduleGateDecision(runId, stepId) {
    const entry = runners.get(runId);
    if (!entry || entry.gateTimer !== null) return;
    const delay =
      config.gateDelayMinMs + random() * (config.gateDelayMaxMs - config.gateDelayMinMs);
    entry.gateTimer = setTimeoutFn(() => {
      entry.gateTimer = null;
      const live = runners.get(runId);
      if (!live) return;
      const run = engine.getRun(runId);
      if (!run || run.status !== RUN_STATUS.WAITING_AUTHOR) return;
      const decision =
        random() < config.approveProbability ? AUTHOR_DECISION.APPROVE : AUTHOR_DECISION.REJECT;
      try {
        live.runner.submitAuthorDecision(stepId, decision, null);
      } catch {
        // The run ended between the check and the decision; nothing to do.
      }
    }, delay);
  }

  function onEngineEvent(event, run) {
    if (!runners.has(run.id)) return;
    if (event.eventType === "AUTHOR_REVIEW_REQUIRED") {
      scheduleGateDecision(run.id, event.stepId);
      return;
    }
    if (event.eventType === "WORKFLOW_COMPLETED") {
      const entry = runners.get(run.id);
      if (entry?.gateTimer != null) {
        clearTimeoutFn(entry.gateTimer);
        entry.gateTimer = null;
      }
      if (run.id === spotlightRunId) spotlightRunId = null;
      runners.delete(run.id);
      // A refill after any completion (ambient or spotlight) keeps the
      // ambient count converging to the target even when the cap blocked
      // an earlier refill.
      scheduleRefill();
    }
  }

  function start() {
    if (started) return;
    started = true;
    unsubscribe = engine.subscribe(onEngineEvent);
    // Stagger the initial runs so they do not move in lockstep.
    for (let i = 0; i < config.ambientTarget; i += 1) {
      if (i === 0) {
        spawn(pickKind(), "ambient");
      } else {
        schedule(() => {
          if (started) spawn(pickKind(), "ambient");
        }, config.staggerMs * i);
      }
    }
  }

  function spawnSpotlight(kind) {
    if (!started) return null;
    return spawn(kind, "spotlight");
  }

  /** Whether a spotlight request would fit right now (below the run cap). */
  function canSpawnSpotlight() {
    return started && runners.size < config.maxRuns;
  }

  function stop() {
    started = false;
    unsubscribe?.();
    unsubscribe = null;
    refillTimer = null;
    for (const timer of pendingTimers) clearTimeoutFn(timer);
    pendingTimers.clear();
    for (const entry of runners.values()) {
      if (entry.gateTimer !== null) clearTimeoutFn(entry.gateTimer);
      entry.runner.stop();
    }
    runners.clear();
    spotlightRunId = null;
  }

  return {
    start,
    stop,
    spawnSpotlight,
    canSpawnSpotlight,
    getSpotlightRunId: () => spotlightRunId,
    getLiveRunIds: () => [...runners.keys()],
    getLiveCount: () => runners.size,
    getAmbientCount: ambientCount,
  };
}
