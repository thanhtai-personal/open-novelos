import type {
  DemoScenario,
  WorkflowDefinition,
  WorkflowKind,
} from "./workflow-types.mjs";

export declare const WORKFLOW_DEFINITIONS: Readonly<
  Record<WorkflowKind, WorkflowDefinition>
>;

export declare function getWorkflowDefinition(kind: WorkflowKind): WorkflowDefinition;

export declare const DEMO_SCENARIOS: ReadonlyArray<Readonly<DemoScenario>>;

export declare function getDemoScenario(scenarioId: string): DemoScenario;
export declare function getDemoScenariosForKind(kind: WorkflowKind): DemoScenario[];
