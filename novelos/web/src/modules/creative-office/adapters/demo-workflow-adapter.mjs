/**
 * Demo workflow adapter (spec §6.1 WorkflowAdapter, §1.1.7).
 *
 * Drives ONE demo run at a time (MVP scope: no parallel runs before the first
 * workflow works correctly — spec §9). The adapter owns timing only: it starts
 * READY steps and completes RUNNING steps after their simulated duration. Every
 * state transition goes through the Workflow Engine, so the adapter cannot
 * invent business outcomes.
 *
 * - Pause/resume and speed (§7 playback) live here: pause freezes the timer,
 *   resume continues with the remaining time, speed scales durations.
 * - Author gates stop the loop: the runner never decides for the author.
 * - `tick()` advances one transition synchronously so tests can drive a whole
 *   run without timers.
 *
 * All runs created here are sourceMode "demo" and must be labelled DEMO/MOCK
 * in the UI. Live integration is a separate phase (P4) with a verified adapter.
 */
import { RUN_STATUS, SOURCE_MODE, STEP_STATUS } from "../domain/workflow-types.mjs";
import { getWorkflowDefinition } from "../domain/workflow-definitions.mjs";

const TERMINAL_RUN_STATUSES = new Set([
  RUN_STATUS.COMPLETED,
  RUN_STATUS.BLOCKED,
  RUN_STATUS.FAILED,
]);

export function createDemoRunner(engine, store, options = {}) {
  const setTimeoutFn = options.setTimeout ?? setTimeout;
  const clearTimeoutFn = options.clearTimeout ?? clearTimeout;
  const nowFn = options.now ?? (() => Date.now());
  let timer = null;
  let timerStartedAt = 0;
  let timerDuration = 0;
  let timerStepId = null;
  let timerSpeed = 1;
  let activeRunId = null;
  let speed = 1;
  let paused = false;

  function clearTimer() {
    if (timer !== null) {
      clearTimeoutFn(timer);
      timer = null;
      timerStepId = null;
    }
  }

  function remainingMs() {
    if (timer === null) return 0;
    return Math.max(0, timerDuration - (nowFn() - timerStartedAt));
  }

  function scheduleCompletion(runId, stepId, durationMs) {
    clearTimer();
    timerDuration = durationMs;
    timerStartedAt = nowFn();
    timerStepId = stepId;
    timerSpeed = speed;
    timer = setTimeoutFn(() => {
      timer = null;
      timerStepId = null;
      if (paused) return;
      const run = engine.getRun(runId);
      const step = run?.steps.find((candidate) => candidate.id === stepId);
      if (run && step && step.status === STEP_STATUS.RUNNING) {
        engine.completeStep(runId, stepId);
      }
      advance();
    }, durationMs);
  }

  /** One synchronous transition: complete a RUNNING step, or start a READY one. */
  function tick() {
    if (!activeRunId) return { advanced: false, reason: "No active run." };
    const run = engine.getRun(activeRunId);
    if (!run) return { advanced: false, reason: "Run not found." };
    if (TERMINAL_RUN_STATUSES.has(run.status)) {
      return { advanced: false, reason: `Run is ${run.status}.` };
    }
    if (run.status === RUN_STATUS.WAITING_AUTHOR) {
      return { advanced: false, reason: "Waiting for the author decision." };
    }
    const running = engine.getRunningSteps(activeRunId);
    if (running.length > 0) {
      engine.completeStep(activeRunId, running[0].id);
      return { advanced: true, action: "completed", stepId: running[0].id };
    }
    const ready = engine.getReadySteps(activeRunId);
    if (ready.length === 0) {
      return { advanced: false, reason: "No READY step to start." };
    }
    const started = engine.startStep(activeRunId, ready[0].id);
    if (!started.started) {
      return { advanced: false, reason: started.reason };
    }
    return { advanced: true, action: "started", stepId: ready[0].id };
  }

  /**
   * Drive the run forward with timers: start the next READY step immediately,
   * then schedule its completion after durationMs / speed.
   */
  function advance() {
    if (!activeRunId || paused) return;
    const run = engine.getRun(activeRunId);
    if (!run || TERMINAL_RUN_STATUSES.has(run.status)) return;
    if (run.status === RUN_STATUS.WAITING_AUTHOR) return;
    const running = engine.getRunningSteps(activeRunId);
    if (running.length > 0) {
      if (timerStepId === running[0].id) return; // completion already scheduled
      const definition = getWorkflowDefinition(run.taskType);
      const stepDef = definition.steps.find((step) => step.id === running[0].id);
      scheduleCompletion(activeRunId, running[0].id, (stepDef?.durationMs ?? 3000) / speed);
      return;
    }
    const ready = engine.getReadySteps(activeRunId);
    if (ready.length === 0) return;
    const started = engine.startStep(activeRunId, ready[0].id);
    if (!started.started) {
      // Room at capacity: retry shortly instead of spinning.
      clearTimer();
      timer = setTimeoutFn(() => {
        timer = null;
        advance();
      }, 800 / speed);
      return;
    }
    const definition = getWorkflowDefinition(run.taskType);
    const stepDef = definition.steps.find((step) => step.id === ready[0].id);
    scheduleCompletion(activeRunId, ready[0].id, (stepDef?.durationMs ?? 3000) / speed);
  }

  function start(kind, scenarioId) {
    clearTimer();
    const run = engine.createRun(kind, scenarioId, SOURCE_MODE.DEMO);
    activeRunId = run.id;
    store.setActiveRun(run.id);
    paused = false;
    store.setPaused(false);
    advance();
    return run;
  }

  function pause() {
    if (paused) return;
    paused = true;
    store.setPaused(true);
    // Freeze the pending completion: remember the remaining time, clear the timer.
    const remaining = remainingMs();
    const stepId = timerStepId;
    clearTimer();
    timerDuration = remaining;
    timerStepId = stepId;
  }

  function resume() {
    if (!paused) return;
    paused = false;
    store.setPaused(false);
    if (timerStepId && activeRunId) {
      const stepId = timerStepId;
      const remaining = timerDuration;
      timerStepId = null;
      scheduleCompletion(activeRunId, stepId, remaining);
    } else {
      advance();
    }
  }

  function setSpeed(nextSpeed) {
    const previousSpeed = speed;
    speed = nextSpeed;
    store.setSpeed(nextSpeed);
    if (paused) {
      // Rescale the frozen remaining time to the new speed.
      if (timerStepId) {
        timerDuration = Math.max(50, (timerDuration * timerSpeed) / nextSpeed);
        timerSpeed = nextSpeed;
      }
      return;
    }
    if (timer === null) return;
    // Rescale the pending completion to the new speed.
    const remaining = remainingMs();
    const stepId = timerStepId;
    clearTimer();
    scheduleCompletion(
      activeRunId,
      stepId,
      Math.max(50, (remaining * previousSpeed) / nextSpeed),
    );
  }

  function submitAuthorDecision(stepId, decision, note = null) {
    if (!activeRunId) throw new Error("No active run.");
    const run = engine.submitAuthorDecision(activeRunId, stepId, decision, note);
    advance();
    return run;
  }

  function stop() {
    clearTimer();
    activeRunId = null;
    paused = false;
  }

  function getActiveRunId() {
    return activeRunId;
  }

  function isPaused() {
    return paused;
  }

  function getSpeed() {
    return speed;
  }

  return {
    start,
    tick,
    advance,
    pause,
    resume,
    setSpeed,
    submitAuthorDecision,
    stop,
    getActiveRunId,
    isPaused,
    getSpeed,
  };
}
