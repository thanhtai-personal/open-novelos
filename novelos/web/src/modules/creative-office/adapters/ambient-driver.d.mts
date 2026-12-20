import type {
  DemoScenario,
  WorkflowKind,
  WorkflowRunState,
} from "../domain/workflow-types.mjs";
import type { WorkflowEngine } from "../domain/workflow-engine.mjs";
import type { WorkflowStore } from "../domain/workflow-store.mjs";

export interface AmbientDriverConfig {
  ambientTarget?: number;
  maxRuns?: number;
  respawnDelayMs?: number;
  staggerMs?: number;
  gateDelayMinMs?: number;
  gateDelayMaxMs?: number;
  approveProbability?: number;
}

export interface AmbientDriverOptions {
  setTimeout?: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (id: unknown) => void;
  random?: () => number;
  config?: AmbientDriverConfig;
}

export interface AmbientDriver {
  start(): void;
  stop(): void;
  spawnSpotlight(kind: WorkflowKind): WorkflowRunState | null;
  /** Whether a spotlight request would fit right now (below the run cap). */
  canSpawnSpotlight(): boolean;
  getSpotlightRunId(): string | null;
  getLiveRunIds(): string[];
  getLiveCount(): number;
  getAmbientCount(): number;
}

export declare const AMBIENT_DEFAULTS: Readonly<{
  ambientTarget: number;
  maxRuns: number;
  respawnDelayMs: number;
  staggerMs: number;
  gateDelayMinMs: number;
  gateDelayMaxMs: number;
  approveProbability: number;
}>;

export declare const AMBIENT_SCENARIOS: ReadonlyArray<DemoScenario>;

export declare function createAmbientDriver(
  engine: WorkflowEngine,
  store: WorkflowStore,
  options?: AmbientDriverOptions,
): AmbientDriver;
