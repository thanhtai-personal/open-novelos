/**
 * Workflow Engine (spec §5, §6.1).
 *
 * The engine — not Phaser, not React — decides stage transitions, dependency
 * resolution, worker assignment and author gates. Presentation layers subscribe
 * to events and render state; they never decide business rules.
 *
 * Rules enforced here:
 * - A step becomes READY only when every dependency is COMPLETED or SKIPPED.
 * - A step's own condition may SKIP it, always with a recorded reason.
 * - SKIPPED, BLOCKED, FAILED and COMPLETED are distinct and never merged.
 * - An author gate stops the run at WAITING_AUTHOR until the author decides.
 * - RAW, EDIT and PUBLIC artifacts are never promoted implicitly.
 * - Diagnostics are warnings; they never block a step.
 * - One run has ONE worker: the requester, who carries the request from room
 *   to room. A step's role names the department handling it; the room's staff
 *   are presentation-only. The requester can only work on one step at a time.
 *
 * The engine is synchronous and pure (time comes from an injected clock), so
 * tests drive it deterministically. The demo runner (adapters/) adds timing.
 */
import {
  ARTIFACT_LIFECYCLE,
  AUTHOR_DECISION,
  AUTHOR_GATE_STATUS,
  DEPENDENCY_OK_STATUSES,
  MAX_GATE_REWORK_ATTEMPTS,
  RUN_OUTCOME,
  RUN_STATUS,
  SOURCE_MODE,
  STEP_STATUS,
  TERMINAL_STEP_STATUSES,
  WORKFLOW_EVENT,
  WORKER_DISPLAY_STATUS,
  WORKER_ROLE,
} from "./workflow-types.mjs";
import { getDemoScenario, getWorkflowDefinition } from "./workflow-definitions.mjs";
import { getOfficeRoom } from "./office-rooms.mjs";

const TERMINAL_RUN_STATUSES = new Set([
  RUN_STATUS.COMPLETED,
  RUN_STATUS.BLOCKED,
  RUN_STATUS.FAILED,
]);

function resolveRoomId(definition, scenario) {
  return typeof definition.roomId === "function"
    ? definition.roomId(scenario)
    : definition.roomId;
}

function resolveLifecycle(produces, scenario) {
  return typeof produces.lifecycle === "function"
    ? produces.lifecycle(scenario)
    : produces.lifecycle;
}

export function createWorkflowEngine(options = {}) {
  const now = options.now ?? (() => Date.now());
  const idPrefix = options.idPrefix ?? "wf";
  let runCounter = 0;
  let eventCounter = 0;
  const runs = new Map();
  const listeners = new Set();

  function nextRunId() {
    runCounter += 1;
    return `${idPrefix}-${now().toString(36)}-${runCounter}`;
  }

  function nextEventId() {
    eventCounter += 1;
    return `evt-${eventCounter}`;
  }

  function emit(run, eventType, stepId, payload = {}) {
    const event = {
      id: nextEventId(),
      workflowId: run.id,
      stepId: stepId ?? null,
      eventType,
      timestamp: now(),
      payload,
    };
    run.events.push(event);
    run.updatedAt = now();
    for (const listener of listeners) listener(event, run);
    return event;
  }

  function findStep(run, stepId) {
    const step = run.steps.find((candidate) => candidate.id === stepId);
    if (!step) throw new Error(`Unknown step ${stepId} in run ${run.id}`);
    return step;
  }

  function findDefinition(run, stepId) {
    const definition = getWorkflowDefinition(run.taskType);
    const step = definition.steps.find((candidate) => candidate.id === stepId);
    if (!step) throw new Error(`Unknown step ${stepId} in workflow ${run.taskType}`);
    return step;
  }

  /** The run's single worker: the requester carrying the request room to room. */
  function getRequester(run) {
    return run.workers.find((worker) => worker.role === WORKER_ROLE.REQUESTER);
  }

  function roomOccupancy(run, roomId) {
    return run.workers.filter(
      (worker) =>
        worker.currentRoom === roomId &&
        worker.currentStep !== null &&
        findStep(run, worker.currentStep).status === STEP_STATUS.RUNNING,
    ).length;
  }

  function recomputeRunStatus(run) {
    if (TERMINAL_RUN_STATUSES.has(run.status)) return;
    const steps = run.steps;
    if (steps.some((step) => step.status === STEP_STATUS.FAILED)) {
      run.status = RUN_STATUS.FAILED;
      emit(run, WORKFLOW_EVENT.WORKFLOW_COMPLETED, null, { status: run.status });
      return;
    }
    const allTerminalOk = steps.every((step) =>
      DEPENDENCY_OK_STATUSES.includes(step.status),
    );
    if (allTerminalOk) {
      run.status = RUN_STATUS.COMPLETED;
      if (!run.outcome) run.outcome = RUN_OUTCOME.DELIVERED;
      emit(run, WORKFLOW_EVENT.WORKFLOW_COMPLETED, null, {
        status: run.status,
        outcome: run.outcome,
      });
      return;
    }
    const hasRunnable = steps.some(
      (step) =>
        step.status === STEP_STATUS.RUNNING || step.status === STEP_STATUS.READY,
    );
    if (hasRunnable) {
      run.status = RUN_STATUS.RUNNING;
      return;
    }
    if (steps.some((step) => step.status === STEP_STATUS.BLOCKED)) {
      run.status = RUN_STATUS.BLOCKED;
      emit(run, WORKFLOW_EVENT.WORKFLOW_COMPLETED, null, { status: run.status });
      return;
    }
    if (run.gates.some((gate) => gate.status === AUTHOR_GATE_STATUS.PENDING)) {
      run.status = RUN_STATUS.WAITING_AUTHOR;
      return;
    }
    run.status = RUN_STATUS.RUNNING;
  }

  /** Evaluate one PENDING step: deps -> block check -> condition -> gate -> READY. */
  function evaluateStep(run, step) {
    if (step.status !== STEP_STATUS.PENDING) return;
    const definition = findDefinition(run, step.id);
    const depsOk = definition.dependencies.every((dependencyId) =>
      DEPENDENCY_OK_STATUSES.includes(findStep(run, dependencyId).status),
    );
    if (!depsOk) return;

    if (definition.blockIf) {
      const block = definition.blockIf(run.scenario);
      if (block.blocked) {
        step.status = STEP_STATUS.BLOCKED;
        step.error = block.reason ?? "Blocked by an unmet condition.";
        emit(run, WORKFLOW_EVENT.STEP_BLOCKED, step.id, { reason: step.error });
        recomputeRunStatus(run);
        return;
      }
    }

    if (definition.condition) {
      const verdict = definition.condition(run.scenario);
      if (!verdict.run) {
        step.status = STEP_STATUS.SKIPPED;
        step.skipReason = verdict.reason ?? "Skipped by workflow condition.";
        step.completedAt = now();
        emit(run, WORKFLOW_EVENT.STEP_SKIPPED, step.id, {
          reason: step.skipReason,
        });
        evaluateDependents(run, step.id);
        recomputeRunStatus(run);
        return;
      }
    }

    if (definition.gate) {
      step.status = STEP_STATUS.WAITING;
      let gate = run.gates.find((candidate) => candidate.stepId === step.id);
      if (!gate) {
        gate = {
          id: `gate-${run.id}-${step.id}`,
          workflowId: run.id,
          stepId: step.id,
          decisionType: definition.gate.decisionType,
          status: AUTHOR_GATE_STATUS.PENDING,
          targetRef: definition.gate.targetRef,
          decision: null,
          decisionNote: null,
          reworkAttempts: 0,
        };
        run.gates.push(gate);
      } else {
        gate.status = AUTHOR_GATE_STATUS.PENDING;
        gate.decision = null;
        gate.decisionNote = null;
      }
      const worker = ensureRequester(run, definition);
      worker.currentStep = step.id;
      worker.status = WORKER_DISPLAY_STATUS.WAITING_AUTHOR;
      worker.displayMessageKey = definition.bubbleKey;
      step.workerId = worker.id;
      emit(run, WORKFLOW_EVENT.AUTHOR_REVIEW_REQUIRED, step.id, {
        decisionType: definition.gate.decisionType,
        targetRef: definition.gate.targetRef,
      });
      recomputeRunStatus(run);
      return;
    }

    step.status = STEP_STATUS.READY;
    emit(run, WORKFLOW_EVENT.STEP_READY, step.id, {});
  }

  function evaluateDependents(run, stepId) {
    const definition = getWorkflowDefinition(run.taskType);
    for (const candidate of definition.steps) {
      if (!candidate.dependencies.includes(stepId)) continue;
      evaluateStep(run, findStep(run, candidate.id));
    }
  }

  /**
   * One requester per run. The first step creates them at the great hall
   * (the intake step runs at the hall counter); every later step moves
   * them to the step's room, keeping the previous room as the walk origin
   * for the scene.
   */
  function ensureRequester(run, definition) {
    let worker = getRequester(run);
    const roomId = resolveRoomId(definition, run.scenario);
    if (!worker) {
      worker = {
        id: `${run.id}:requester`,
        role: WORKER_ROLE.REQUESTER,
        workflowId: run.id,
        currentRoom: roomId,
        previousRoom: "hall",
        currentStep: null,
        status: WORKER_DISPLAY_STATUS.IDLE,
        displayMessageKey: null,
        currentArtifactRefs: [],
      };
      run.workers.push(worker);
      return worker;
    }
    worker.previousRoom = worker.currentRoom;
    worker.currentRoom = roomId;
    return worker;
  }

  function setWorkerIdle(run, step) {
    if (!step.workerId) return;
    const worker = run.workers.find((candidate) => candidate.id === step.workerId);
    if (!worker) return;
    worker.currentStep = null;
    worker.status = WORKER_DISPLAY_STATUS.IDLE;
    worker.displayMessageKey = "generic.COMPLETED";
  }

  function createRun(kind, scenarioId, sourceMode = SOURCE_MODE.DEMO) {
    const definition = getWorkflowDefinition(kind);
    const scenario = getDemoScenario(scenarioId);
    if (scenario.kind !== kind) {
      throw new Error(`Scenario ${scenarioId} belongs to ${scenario.kind}, not ${kind}`);
    }
    const run = {
      id: nextRunId(),
      taskType: kind,
      titleVi: definition.titleVi,
      titleEn: definition.titleEn,
      status: RUN_STATUS.RUNNING,
      outcome: null,
      createdAt: now(),
      updatedAt: now(),
      sourceMode,
      scenarioId,
      scenario: { ...scenario.context },
      steps: definition.steps.map((step) => ({
        id: step.id,
        stage: step.stage,
        roomId: resolveRoomId(step, scenario.context),
        role: step.role,
        status: STEP_STATUS.PENDING,
        dependencies: [...step.dependencies],
        inputRefs: [],
        outputRefs: [],
        skipReason: null,
        error: null,
        diagnostics: [],
        startedAt: null,
        completedAt: null,
        attempts: 0,
        workerId: null,
        waitReason: null,
      })),
      workers: [],
      artifacts: [],
      events: [],
      gates: [],
    };
    runs.set(run.id, run);
    emit(run, WORKFLOW_EVENT.WORKFLOW_CREATED, null, {
      taskType: kind,
      scenarioId,
      sourceMode,
    });
    for (const step of run.steps) evaluateStep(run, step);
    recomputeRunStatus(run);
    return run;
  }

  function startStep(runId, stepId) {
    const run = runs.get(runId);
    if (!run) throw new Error(`Unknown run ${runId}`);
    const step = findStep(run, stepId);
    if (step.status !== STEP_STATUS.READY) {
      return { started: false, reason: `Step ${stepId} is ${step.status}, not READY.` };
    }
    const definition = findDefinition(run, stepId);
    const room = getOfficeRoom(step.roomId);
    if (room && roomOccupancy(run, step.roomId) >= room.capacity) {
      return { started: false, reason: `Room ${step.roomId} is at capacity.` };
    }
    // The requester is one person: they cannot work on two steps at once.
    const requester = getRequester(run);
    if (requester?.currentStep) {
      const current = findStep(run, requester.currentStep);
      if (current.status === STEP_STATUS.RUNNING) {
        return {
          started: false,
          reason: `The requester is busy on step ${current.id}.`,
        };
      }
    }
    const worker = ensureRequester(run, definition);
    step.status = STEP_STATUS.RUNNING;
    step.startedAt = now();
    step.attempts += 1;
    step.workerId = worker.id;
    worker.currentStep = step.id;
    worker.status = definition.displayStatus;
    worker.displayMessageKey = definition.bubbleKey;
    emit(run, WORKFLOW_EVENT.STEP_STARTED, step.id, {
      workerId: worker.id,
      roomId: step.roomId,
      role: step.role,
    });
    recomputeRunStatus(run);
    return { started: true };
  }

  function completeStep(runId, stepId, result = {}) {
    const run = runs.get(runId);
    if (!run) throw new Error(`Unknown run ${runId}`);
    const step = findStep(run, stepId);
    if (step.status !== STEP_STATUS.RUNNING) {
      throw new Error(`Cannot complete step ${stepId}: status is ${step.status}.`);
    }
    const definition = findDefinition(run, stepId);
    step.status = STEP_STATUS.COMPLETED;
    step.completedAt = now();
    step.outputRefs = result.outputRefs ?? step.outputRefs;
    if (definition.diagnostics) {
      step.diagnostics = [...definition.diagnostics(run.scenario)];
    }
    setWorkerIdle(run, step);
    emit(run, WORKFLOW_EVENT.STEP_COMPLETED, step.id, {
      diagnostics: step.diagnostics,
      outputRefs: step.outputRefs,
    });
    if (definition.produces) {
      const lifecycle = resolveLifecycle(definition.produces, run.scenario);
      const artifact = {
        id: `art-${run.id}-${step.id}`,
        type: definition.produces.type,
        ownerId: run.id,
        sourceVersion: run.scenario.sourceVersion ?? null,
        lifecycle,
        provenance: run.sourceMode,
      };
      run.artifacts.push(artifact);
      emit(run, WORKFLOW_EVENT.ARTIFACT_SAVED, step.id, {
        artifactId: artifact.id,
        type: artifact.type,
        lifecycle: artifact.lifecycle,
      });
    }
    evaluateDependents(run, step.id);
    recomputeRunStatus(run);
    return run;
  }

  function blockStep(runId, stepId, reason) {
    const run = runs.get(runId);
    if (!run) throw new Error(`Unknown run ${runId}`);
    const step = findStep(run, stepId);
    if (![STEP_STATUS.READY, STEP_STATUS.RUNNING].includes(step.status)) {
      throw new Error(`Cannot block step ${stepId}: status is ${step.status}.`);
    }
    step.status = STEP_STATUS.BLOCKED;
    step.error = reason;
    if (step.workerId) {
      const worker = run.workers.find((candidate) => candidate.id === step.workerId);
      if (worker) {
        worker.currentStep = null;
        worker.status = WORKER_DISPLAY_STATUS.BLOCKED;
        worker.displayMessageKey = "generic.BLOCKED";
      }
    }
    emit(run, WORKFLOW_EVENT.STEP_BLOCKED, step.id, { reason });
    recomputeRunStatus(run);
    return run;
  }

  function failStep(runId, stepId, error) {
    const run = runs.get(runId);
    if (!run) throw new Error(`Unknown run ${runId}`);
    const step = findStep(run, stepId);
    if (![STEP_STATUS.READY, STEP_STATUS.RUNNING].includes(step.status)) {
      throw new Error(`Cannot fail step ${stepId}: status is ${step.status}.`);
    }
    step.status = STEP_STATUS.FAILED;
    step.error = error;
    if (step.workerId) {
      const worker = run.workers.find((candidate) => candidate.id === step.workerId);
      if (worker) {
        worker.currentStep = null;
        worker.status = WORKER_DISPLAY_STATUS.FAILED;
        worker.displayMessageKey = "generic.FAILED";
      }
    }
    emit(run, WORKFLOW_EVENT.STEP_FAILED, step.id, { error });
    recomputeRunStatus(run);
    return run;
  }

  function submitAuthorDecision(runId, stepId, decision, note = null) {
    const run = runs.get(runId);
    if (!run) throw new Error(`Unknown run ${runId}`);
    if (!Object.values(AUTHOR_DECISION).includes(decision)) {
      throw new Error(`Unknown author decision: ${decision}`);
    }
    const step = findStep(run, stepId);
    const gate = run.gates.find((candidate) => candidate.stepId === stepId);
    if (!gate || gate.status !== AUTHOR_GATE_STATUS.PENDING) {
      throw new Error(`No pending author gate on step ${stepId}.`);
    }
    if (step.status !== STEP_STATUS.WAITING) {
      throw new Error(`Gate step ${stepId} is ${step.status}, not WAITING.`);
    }
    const definition = findDefinition(run, stepId);
    emit(run, WORKFLOW_EVENT.AUTHOR_DECISION_RECEIVED, step.id, {
      decision,
      decisionType: gate.decisionType,
      targetRef: gate.targetRef,
      note,
    });

    if (decision === AUTHOR_DECISION.APPROVE) {
      gate.status = AUTHOR_GATE_STATUS.APPROVED;
      gate.decision = decision;
      gate.decisionNote = note;
      step.status = STEP_STATUS.COMPLETED;
      step.completedAt = now();
      setWorkerIdle(run, step);
      emit(run, WORKFLOW_EVENT.STEP_COMPLETED, step.id, { decision });
      evaluateDependents(run, step.id);
      recomputeRunStatus(run);
      return run;
    }

    if (decision === AUTHOR_DECISION.REJECT) {
      gate.status = AUTHOR_GATE_STATUS.REJECTED;
      gate.decision = decision;
      gate.decisionNote = note;
      step.status = STEP_STATUS.COMPLETED;
      step.completedAt = now();
      setWorkerIdle(run, step);
      emit(run, WORKFLOW_EVENT.STEP_COMPLETED, step.id, { decision });
      // Every remaining step is SKIPPED with the recorded reason — never silently dropped.
      for (const remaining of run.steps) {
        if (TERMINAL_STEP_STATUSES.includes(remaining.status)) continue;
        remaining.status = STEP_STATUS.SKIPPED;
        remaining.skipReason = "Tác giả từ chối — workflow kết thúc tại author gate.";
        remaining.completedAt = now();
        if (remaining.workerId) {
          const worker = run.workers.find(
            (candidate) => candidate.id === remaining.workerId,
          );
          if (worker) {
            worker.currentStep = null;
            worker.status = WORKER_DISPLAY_STATUS.IDLE;
            worker.displayMessageKey = null;
          }
        }
        emit(run, WORKFLOW_EVENT.STEP_SKIPPED, remaining.id, {
          reason: remaining.skipReason,
        });
      }
      run.outcome = RUN_OUTCOME.REJECTED;
      recomputeRunStatus(run);
      return run;
    }

    // REQUEST_CHANGES: rework loop back to the gate's rework steps.
    gate.reworkAttempts += 1;
    if (gate.reworkAttempts > MAX_GATE_REWORK_ATTEMPTS) {
      gate.status = AUTHOR_GATE_STATUS.CHANGES_REQUESTED;
      gate.decision = decision;
      gate.decisionNote = note;
      step.status = STEP_STATUS.BLOCKED;
      step.error = `Quá ${MAX_GATE_REWORK_ATTEMPTS} lần sửa theo yêu cầu tác giả.`;
      emit(run, WORKFLOW_EVENT.STEP_BLOCKED, step.id, { reason: step.error });
      recomputeRunStatus(run);
      return run;
    }
    gate.status = AUTHOR_GATE_STATUS.CHANGES_REQUESTED;
    gate.decision = decision;
    gate.decisionNote = note;
    run.scenario = { ...run.scenario, ...(definition.gate.reworkScenario ?? {}) };
    const reworkSet = new Set(definition.gate.reworkSteps);
    for (const target of run.steps) {
      if (!reworkSet.has(target.id)) continue;
      target.status = STEP_STATUS.PENDING;
      target.skipReason = null;
      target.error = null;
      target.diagnostics = [];
      target.startedAt = null;
      target.completedAt = null;
      target.workerId = null;
    }
    for (const worker of run.workers) {
      if (worker.currentStep && reworkSet.has(worker.currentStep)) {
        worker.currentStep = null;
        worker.status = WORKER_DISPLAY_STATUS.IDLE;
        worker.displayMessageKey = null;
      }
    }
    // The gate worker goes idle; the gate re-opens once the rework chain reaches it again.
    const gateWorker = step.workerId
      ? run.workers.find((candidate) => candidate.id === step.workerId)
      : undefined;
    step.status = STEP_STATUS.PENDING;
    step.workerId = null;
    if (gateWorker) {
      gateWorker.currentStep = null;
      gateWorker.status = WORKER_DISPLAY_STATUS.IDLE;
      gateWorker.displayMessageKey = null;
    }
    // Re-evaluate the rework chain in definition order.
    const workflow = getWorkflowDefinition(run.taskType);
    for (const candidate of workflow.steps) {
      evaluateStep(run, findStep(run, candidate.id));
    }
    recomputeRunStatus(run);
    return run;
  }

  function getRun(runId) {
    return runs.get(runId);
  }

  function getReadySteps(runId) {
    const run = runs.get(runId);
    if (!run) throw new Error(`Unknown run ${runId}`);
    return run.steps.filter((step) => step.status === STEP_STATUS.READY);
  }

  function getRunningSteps(runId) {
    const run = runs.get(runId);
    if (!run) throw new Error(`Unknown run ${runId}`);
    return run.steps.filter((step) => step.status === STEP_STATUS.RUNNING);
  }

  function getPendingGate(runId) {
    const run = runs.get(runId);
    if (!run) throw new Error(`Unknown run ${runId}`);
    return run.gates.find((gate) => gate.status === AUTHOR_GATE_STATUS.PENDING) ?? null;
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return {
    createRun,
    getRun,
    startStep,
    completeStep,
    blockStep,
    failStep,
    submitAuthorDecision,
    getReadySteps,
    getRunningSteps,
    getPendingGate,
    subscribe,
  };
}

/** Status counts for one run (dashboard progress, step list summaries). */
export function getRunSummary(run) {
  const summary = {
    total: run.steps.length,
    completed: 0,
    skipped: 0,
    blocked: 0,
    failed: 0,
    running: 0,
    ready: 0,
    waiting: 0,
    pending: 0,
  };
  for (const step of run.steps) {
    if (step.status === STEP_STATUS.COMPLETED) summary.completed += 1;
    else if (step.status === STEP_STATUS.SKIPPED) summary.skipped += 1;
    else if (step.status === STEP_STATUS.BLOCKED) summary.blocked += 1;
    else if (step.status === STEP_STATUS.FAILED) summary.failed += 1;
    else if (step.status === STEP_STATUS.RUNNING) summary.running += 1;
    else if (step.status === STEP_STATUS.READY) summary.ready += 1;
    else if (step.status === STEP_STATUS.WAITING) summary.waiting += 1;
    else summary.pending += 1;
  }
  return summary;
}

/** Lifecycle report for one run: which of RAW/EDIT/PUBLIC actually exist. */
export function getLifecycleReport(run) {
  const report = {
    [ARTIFACT_LIFECYCLE.RAW]: null,
    [ARTIFACT_LIFECYCLE.EDIT]: null,
    [ARTIFACT_LIFECYCLE.PUBLIC]: null,
  };
  for (const artifact of run.artifacts) {
    report[artifact.lifecycle] = artifact;
  }
  return report;
}
