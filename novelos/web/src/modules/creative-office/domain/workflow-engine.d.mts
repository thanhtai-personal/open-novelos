import type {
  ArtifactLifecycle,
  AuthorDecision,
  AuthorGateState,
  WorkflowEventRecord,
  WorkflowKind,
  WorkflowRunState,
  WorkflowStepState,
} from "./workflow-types.mjs";

export interface WorkflowEngineOptions {
  now?: () => number;
  idPrefix?: string;
}

export interface StartStepResult {
  started: boolean;
  reason?: string;
}

export interface WorkflowEngine {
  createRun(
    kind: WorkflowKind,
    scenarioId: string,
    sourceMode?: "demo" | "live",
  ): WorkflowRunState;
  getRun(runId: string): WorkflowRunState | undefined;
  startStep(runId: string, stepId: string): StartStepResult;
  completeStep(
    runId: string,
    stepId: string,
    result?: { outputRefs?: string[] },
  ): WorkflowRunState;
  blockStep(runId: string, stepId: string, reason: string): WorkflowRunState;
  failStep(runId: string, stepId: string, error: string): WorkflowRunState;
  submitAuthorDecision(
    runId: string,
    stepId: string,
    decision: AuthorDecision,
    note?: string | null,
  ): WorkflowRunState;
  getReadySteps(runId: string): WorkflowStepState[];
  getRunningSteps(runId: string): WorkflowStepState[];
  getPendingGate(runId: string): AuthorGateState | null;
  subscribe(
    listener: (event: WorkflowEventRecord, run: WorkflowRunState) => void,
  ): () => void;
}

export declare function createWorkflowEngine(
  options?: WorkflowEngineOptions,
): WorkflowEngine;

export interface RunSummary {
  total: number;
  completed: number;
  skipped: number;
  blocked: number;
  failed: number;
  running: number;
  ready: number;
  waiting: number;
  pending: number;
}

export declare function getRunSummary(run: WorkflowRunState): RunSummary;

export declare function getLifecycleReport(
  run: WorkflowRunState,
): Record<
  ArtifactLifecycle,
  {
    id: string;
    type: string;
    ownerId: string;
    sourceVersion: string | null;
    lifecycle: ArtifactLifecycle;
    provenance: "demo" | "live";
  } | null
>;
