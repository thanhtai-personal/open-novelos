import type {
  AuthorGateState,
  WorkflowRunState,
} from "./workflow-types.mjs";
import type { RunSummary, WorkflowEngine } from "./workflow-engine.mjs";

export interface WorkflowSnapshot {
  version: number;
  activeRunId: string | null;
  run: (WorkflowRunState & { summary: RunSummary }) | null;
  selectedWorkerId: string | null;
  selectedStepId: string | null;
  pendingGate: AuthorGateState | null;
  playback: { paused: boolean; speed: number };
}

export interface WorkflowStore {
  getSnapshot(): WorkflowSnapshot;
  setActiveRun(runId: string | null): void;
  selectWorker(workerId: string | null): void;
  selectStep(stepId: string | null): void;
  setPaused(paused: boolean): void;
  setSpeed(speed: number): void;
  subscribe(listener: () => void): () => void;
}

export declare function createWorkflowStore(engine: WorkflowEngine): WorkflowStore;
