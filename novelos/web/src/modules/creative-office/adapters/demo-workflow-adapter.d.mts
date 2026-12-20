import type { AuthorDecision, WorkflowKind, WorkflowRunState } from "../domain/workflow-types.mjs";
import type { WorkflowEngine } from "../domain/workflow-engine.mjs";
import type { WorkflowStore } from "../domain/workflow-store.mjs";

export interface DemoRunnerOptions {
  setTimeout?: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (id: unknown) => void;
  now?: () => number;
}

export interface TickResult {
  advanced: boolean;
  reason?: string;
  action?: "started" | "completed";
  stepId?: string;
}

export interface DemoRunner {
  start(kind: WorkflowKind, scenarioId: string): WorkflowRunState;
  tick(): TickResult;
  advance(): void;
  pause(): void;
  resume(): void;
  setSpeed(speed: number): void;
  submitAuthorDecision(
    stepId: string,
    decision: AuthorDecision,
    note?: string | null,
  ): WorkflowRunState;
  stop(): void;
  getActiveRunId(): string | null;
  isPaused(): boolean;
  getSpeed(): number;
}

export declare function createDemoRunner(
  engine: WorkflowEngine,
  store: WorkflowStore,
  options?: DemoRunnerOptions,
): DemoRunner;
