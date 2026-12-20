export declare const STEP_STATUS: Readonly<{
  PENDING: "PENDING";
  READY: "READY";
  RUNNING: "RUNNING";
  WAITING: "WAITING";
  SKIPPED: "SKIPPED";
  COMPLETED: "COMPLETED";
  BLOCKED: "BLOCKED";
  FAILED: "FAILED";
}>;
export type StepStatus = (typeof STEP_STATUS)[keyof typeof STEP_STATUS];

export declare const DEPENDENCY_OK_STATUSES: ReadonlyArray<StepStatus>;
export declare const TERMINAL_STEP_STATUSES: ReadonlyArray<StepStatus>;

export declare const RUN_STATUS: Readonly<{
  RUNNING: "RUNNING";
  WAITING_AUTHOR: "WAITING_AUTHOR";
  COMPLETED: "COMPLETED";
  BLOCKED: "BLOCKED";
  FAILED: "FAILED";
}>;
export type RunStatus = (typeof RUN_STATUS)[keyof typeof RUN_STATUS];

export declare const RUN_OUTCOME: Readonly<{
  DELIVERED: "delivered";
  REJECTED: "rejected";
}>;
export type RunOutcome = (typeof RUN_OUTCOME)[keyof typeof RUN_OUTCOME];

export declare const WORKFLOW_KIND: Readonly<{
  WRITE: "write";
  REVISE: "revise";
  OUTLINE: "outline";
}>;
export type WorkflowKind = (typeof WORKFLOW_KIND)[keyof typeof WORKFLOW_KIND];

export declare const WORKFLOW_EVENT: Readonly<{
  WORKFLOW_CREATED: "WORKFLOW_CREATED";
  STEP_READY: "STEP_READY";
  STEP_STARTED: "STEP_STARTED";
  STEP_COMPLETED: "STEP_COMPLETED";
  STEP_SKIPPED: "STEP_SKIPPED";
  STEP_BLOCKED: "STEP_BLOCKED";
  STEP_FAILED: "STEP_FAILED";
  AUTHOR_REVIEW_REQUIRED: "AUTHOR_REVIEW_REQUIRED";
  AUTHOR_DECISION_RECEIVED: "AUTHOR_DECISION_RECEIVED";
  ARTIFACT_SAVED: "ARTIFACT_SAVED";
  WORKFLOW_COMPLETED: "WORKFLOW_COMPLETED";
}>;
export type WorkflowEventType = (typeof WORKFLOW_EVENT)[keyof typeof WORKFLOW_EVENT];

export declare const WORKER_DISPLAY_STATUS: Readonly<{
  IDLE: "IDLE";
  RECEIVING: "RECEIVING";
  READING: "READING";
  ANALYZING: "ANALYZING";
  RESEARCHING: "RESEARCHING";
  PLANNING: "PLANNING";
  WRITING: "WRITING";
  CRITIQUING: "CRITIQUING";
  REVISING: "REVISING";
  EVALUATING: "EVALUATING";
  SETTLING: "SETTLING";
  WAITING_AUTHOR: "WAITING_AUTHOR";
  COMPLETED: "COMPLETED";
  BLOCKED: "BLOCKED";
  FAILED: "FAILED";
}>;
export type WorkerDisplayStatus =
  (typeof WORKER_DISPLAY_STATUS)[keyof typeof WORKER_DISPLAY_STATUS];

export declare const WORKER_ROLE: Readonly<{
  REQUESTER: "requester";
  COORDINATOR: "coordinator";
  LIBRARIAN: "librarian";
  RESEARCHER: "researcher";
  ARCHITECT: "architect";
  PLANNER: "planner";
  WRITER: "writer";
  CRITIC: "critic";
  REVISER: "reviser";
  EVALUATOR: "evaluator";
  CONTINUITY: "continuity";
}>;
export type WorkerRole = (typeof WORKER_ROLE)[keyof typeof WORKER_ROLE];

export declare const ARTIFACT_LIFECYCLE: Readonly<{
  RAW: "RAW";
  EDIT: "EDIT";
  PUBLIC: "PUBLIC";
}>;
export type ArtifactLifecycle =
  (typeof ARTIFACT_LIFECYCLE)[keyof typeof ARTIFACT_LIFECYCLE];

export declare const AUTHOR_DECISION: Readonly<{
  APPROVE: "approve";
  REJECT: "reject";
  REQUEST_CHANGES: "request-changes";
}>;
export type AuthorDecision = (typeof AUTHOR_DECISION)[keyof typeof AUTHOR_DECISION];

export declare const AUTHOR_GATE_STATUS: Readonly<{
  PENDING: "PENDING";
  APPROVED: "APPROVED";
  REJECTED: "REJECTED";
  CHANGES_REQUESTED: "CHANGES_REQUESTED";
}>;
export type AuthorGateStatus =
  (typeof AUTHOR_GATE_STATUS)[keyof typeof AUTHOR_GATE_STATUS];

export declare const SOURCE_MODE: Readonly<{
  DEMO: "demo";
  LIVE: "live";
}>;
export type SourceMode = (typeof SOURCE_MODE)[keyof typeof SOURCE_MODE];

export declare const OUTLINE_DIAGNOSTIC: Readonly<{
  EVENT_AS_L2_PHASE: "EVENT_AS_L2_PHASE";
  TOPIC_AS_STORY: "TOPIC_AS_STORY";
  MAIN_PLOT_ONLY: "MAIN_PLOT_ONLY";
  TIMELINE_QUOTA: "TIMELINE_QUOTA";
  CHAPTERIZATION_TOO_EARLY: "CHAPTERIZATION_TOO_EARLY";
  LEVEL_BY_LABEL_ONLY: "LEVEL_BY_LABEL_ONLY";
}>;
export type OutlineDiagnostic =
  (typeof OUTLINE_DIAGNOSTIC)[keyof typeof OUTLINE_DIAGNOSTIC];

export declare const MAX_GATE_REWORK_ATTEMPTS: number;

/** A workflow step definition (static, from workflow-definitions.mjs). */
export interface WorkflowStepDefinition {
  id: string;
  stage: string;
  roomId: string | ((scenario: ScenarioContext) => string);
  role: WorkerRole;
  dependencies: readonly string[];
  /** Simulated work duration in ms. Used only by the demo runner, never by the engine. */
  durationMs: number;
  displayStatus: WorkerDisplayStatus;
  /** Bubble message key while the step runs (resolved by bubble-text.mjs). */
  bubbleKey: string;
  /** Optional condition: when it returns { run: false }, the step is SKIPPED with the reason. */
  condition?: (scenario: ScenarioContext) => { run: boolean; reason?: string };
  /** Optional block check: when it returns { blocked: true }, the step is BLOCKED. */
  blockIf?: (scenario: ScenarioContext) => { blocked: boolean; reason?: string };
  /** Author gate attached to this step (the step waits for a decision instead of running). */
  gate?: {
    decisionType: string;
    targetRef: string;
    /** Steps reset to PENDING when the author requests changes. */
    reworkSteps: readonly string[];
    /** Scenario patch applied for the rework pass. */
    reworkScenario?: Partial<ScenarioContext>;
  };
  /** Artifact produced when the step completes. */
  produces?: {
    type: string;
    lifecycle: ArtifactLifecycle | ((scenario: ScenarioContext) => ArtifactLifecycle);
  };
  /** Outline diagnostics attached when the step completes (warnings, never blockers). */
  diagnostics?: (scenario: ScenarioContext) => readonly OutlineDiagnostic[];
}

export interface WorkflowDefinition {
  kind: WorkflowKind;
  titleVi: string;
  titleEn: string;
  steps: readonly WorkflowStepDefinition[];
}

/** Demo scenario input: the facts a step condition may depend on. */
export interface ScenarioContext {
  hasCreativeGap?: boolean;
  gapKind?: "ideas" | "research";
  needsScenePlan?: boolean;
  criticWaived?: boolean;
  hasMaterialFinding?: boolean;
  needsEval?: boolean;
  missingSource?: "chapter-card" | "chapter-source" | "parent-node";
  reviseScope?: "narrow" | "structural";
  changesWorldFacts?: boolean;
  sourceBranch?: "RAW" | "EDIT";
  sourceVersion?: string;
  needsExtraSources?: boolean;
  outlineDiagnostics?: readonly OutlineDiagnostic[];
  chapterizeRequested?: boolean;
  branchDeepEnough?: boolean;
}

export interface DemoScenario {
  id: string;
  kind: WorkflowKind;
  labelVi: string;
  labelEn: string;
  descriptionVi: string;
  descriptionEn: string;
  context: ScenarioContext;
}

export interface WorkflowStepState {
  id: string;
  stage: string;
  roomId: string;
  role: WorkerRole;
  status: StepStatus;
  dependencies: readonly string[];
  inputRefs: readonly string[];
  outputRefs: readonly string[];
  skipReason: string | null;
  error: string | null;
  diagnostics: readonly OutlineDiagnostic[];
  startedAt: number | null;
  completedAt: number | null;
  attempts: number;
  workerId: string | null;
  waitReason: string | null;
}

export interface WorkerState {
  id: string;
  role: WorkerRole;
  workflowId: string;
  currentRoom: string;
  /** Room the worker walked from (walk origin for the scene). */
  previousRoom: string;
  currentStep: string | null;
  status: WorkerDisplayStatus;
  displayMessageKey: string | null;
  currentArtifactRefs: readonly string[];
}

export interface ArtifactRecord {
  id: string;
  type: string;
  ownerId: string;
  sourceVersion: string | null;
  lifecycle: ArtifactLifecycle;
  provenance: SourceMode;
}

export interface WorkflowEventRecord {
  id: string;
  workflowId: string;
  stepId: string | null;
  eventType: WorkflowEventType;
  timestamp: number;
  payload: Record<string, unknown>;
}

export interface AuthorGateState {
  id: string;
  workflowId: string;
  stepId: string;
  decisionType: string;
  status: AuthorGateStatus;
  targetRef: string;
  decision: AuthorDecision | null;
  decisionNote: string | null;
  reworkAttempts: number;
}

export interface WorkflowRunState {
  id: string;
  taskType: WorkflowKind;
  titleVi: string;
  titleEn: string;
  status: RunStatus;
  outcome: RunOutcome | null;
  createdAt: number;
  updatedAt: number;
  sourceMode: SourceMode;
  scenarioId: string;
  scenario: ScenarioContext;
  steps: WorkflowStepState[];
  workers: WorkerState[];
  artifacts: ArtifactRecord[];
  events: WorkflowEventRecord[];
  gates: AuthorGateState[];
}
