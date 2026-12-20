/**
 * WorkflowStateStore (spec §6.1).
 *
 * Holds the current state the UI renders: the active run snapshot, the
 * selection (worker / step / gate) and playback state. The store never decides
 * business rules — it mirrors the engine and notifies React subscribers.
 *
 * Snapshots are fresh objects on every engine event so React can rely on
 * referential change (useSyncExternalStore-compatible).
 */
import { getRunSummary } from "./workflow-engine.mjs";

function snapshotRun(run) {
  if (!run) return null;
  return {
    ...run,
    scenario: { ...run.scenario },
    steps: run.steps.map((step) => ({
      ...step,
      dependencies: [...step.dependencies],
      inputRefs: [...step.inputRefs],
      outputRefs: [...step.outputRefs],
      diagnostics: [...step.diagnostics],
    })),
    workers: run.workers.map((worker) => ({
      ...worker,
      currentArtifactRefs: [...worker.currentArtifactRefs],
    })),
    artifacts: run.artifacts.map((artifact) => ({ ...artifact })),
    events: [...run.events],
    gates: run.gates.map((gate) => ({ ...gate })),
    summary: getRunSummary(run),
  };
}

export function createWorkflowStore(engine) {
  const listeners = new Set();
  let activeRunId = null;
  let selectedWorkerId = null;
  let selectedStepId = null;
  let playback = { paused: false, speed: 1 };
  let version = 0;
  // Cached snapshot: getSnapshot() must return the SAME object reference while
  // nothing changed, or useSyncExternalStore re-renders in an infinite loop.
  let cachedSnapshot = null;
  let cachedVersion = -1;

  function notify() {
    version += 1;
    cachedSnapshot = null;
    for (const listener of listeners) listener();
  }

  engine.subscribe(() => notify());

  function getSnapshot() {
    if (cachedSnapshot && cachedVersion === version) return cachedSnapshot;
    const run = activeRunId ? engine.getRun(activeRunId) : undefined;
    cachedSnapshot = {
      version,
      activeRunId,
      run: snapshotRun(run),
      selectedWorkerId,
      selectedStepId,
      pendingGate: activeRunId ? engine.getPendingGate(activeRunId) : null,
      playback: { ...playback },
    };
    cachedVersion = version;
    return cachedSnapshot;
  }

  function setActiveRun(runId) {
    activeRunId = runId;
    selectedWorkerId = null;
    selectedStepId = null;
    notify();
  }

  function selectWorker(workerId) {
    selectedWorkerId = workerId;
    notify();
  }

  function selectStep(stepId) {
    selectedStepId = stepId;
    notify();
  }

  function setPaused(paused) {
    playback = { ...playback, paused };
    notify();
  }

  function setSpeed(speed) {
    playback = { ...playback, speed };
    notify();
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return {
    getSnapshot,
    setActiveRun,
    selectWorker,
    selectStep,
    setPaused,
    setSpeed,
    subscribe,
  };
}
