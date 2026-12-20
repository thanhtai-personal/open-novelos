/**
 * Workflow domain constants for the NovelOS Creative Office Simulator.
 *
 * Source of truth: novelos/docs/requirements/NOVELOS_CREATIVE_OFFICE_SIMULATOR_SPEC.md
 * (§4.2 step statuses, §4.3 worker display statuses, §5 data model and events).
 *
 * This module is pure JavaScript (no DOM, no Phaser, no React) so the workflow
 * engine can be unit-tested with node --test. Types live in workflow-types.d.mts.
 */

/** Step statuses (§4.2). SKIPPED, BLOCKED and COMPLETED are never merged. */
export const STEP_STATUS = Object.freeze({
  PENDING: "PENDING",
  READY: "READY",
  RUNNING: "RUNNING",
  WAITING: "WAITING",
  SKIPPED: "SKIPPED",
  COMPLETED: "COMPLETED",
  BLOCKED: "BLOCKED",
  FAILED: "FAILED",
});

/** Step statuses that satisfy a dependency (a skipped step does not block its dependents). */
export const DEPENDENCY_OK_STATUSES = Object.freeze([
  STEP_STATUS.COMPLETED,
  STEP_STATUS.SKIPPED,
]);

/** Terminal step statuses: the step will not transition again. */
export const TERMINAL_STEP_STATUSES = Object.freeze([
  STEP_STATUS.SKIPPED,
  STEP_STATUS.COMPLETED,
  STEP_STATUS.BLOCKED,
  STEP_STATUS.FAILED,
]);

/** Run statuses. WAITING_AUTHOR means the run is stopped at an author gate. */
export const RUN_STATUS = Object.freeze({
  RUNNING: "RUNNING",
  WAITING_AUTHOR: "WAITING_AUTHOR",
  COMPLETED: "COMPLETED",
  BLOCKED: "BLOCKED",
  FAILED: "FAILED",
});

/** Run outcomes, recorded when a run reaches a terminal status. */
export const RUN_OUTCOME = Object.freeze({
  DELIVERED: "delivered",
  REJECTED: "rejected",
});

/** The three workflow kinds (§3). */
export const WORKFLOW_KIND = Object.freeze({
  WRITE: "write",
  REVISE: "revise",
  OUTLINE: "outline",
});

/** Workflow event types (§5). */
export const WORKFLOW_EVENT = Object.freeze({
  WORKFLOW_CREATED: "WORKFLOW_CREATED",
  STEP_READY: "STEP_READY",
  STEP_STARTED: "STEP_STARTED",
  STEP_COMPLETED: "STEP_COMPLETED",
  STEP_SKIPPED: "STEP_SKIPPED",
  STEP_BLOCKED: "STEP_BLOCKED",
  STEP_FAILED: "STEP_FAILED",
  AUTHOR_REVIEW_REQUIRED: "AUTHOR_REVIEW_REQUIRED",
  AUTHOR_DECISION_RECEIVED: "AUTHOR_DECISION_RECEIVED",
  ARTIFACT_SAVED: "ARTIFACT_SAVED",
  WORKFLOW_COMPLETED: "WORKFLOW_COMPLETED",
});

/** Worker display statuses (§4.3). */
export const WORKER_DISPLAY_STATUS = Object.freeze({
  IDLE: "IDLE",
  RECEIVING: "RECEIVING",
  READING: "READING",
  ANALYZING: "ANALYZING",
  RESEARCHING: "RESEARCHING",
  PLANNING: "PLANNING",
  WRITING: "WRITING",
  CRITIQUING: "CRITIQUING",
  REVISING: "REVISING",
  EVALUATING: "EVALUATING",
  SETTLING: "SETTLING",
  WAITING_AUTHOR: "WAITING_AUTHOR",
  COMPLETED: "COMPLETED",
  BLOCKED: "BLOCKED",
  FAILED: "FAILED",
});

/**
 * Worker roles (§4.1). A role is an assignment, not a fixed person or room.
 *
 * Step roles name the DEPARTMENT that handles a step (coordinator, librarian,
 * ...). A run itself has exactly ONE worker: the REQUESTER — the person who
 * carries the request from room to room. Each room's department staff are
 * presentation-only (the scene renders them); they are not engine workers.
 */
export const WORKER_ROLE = Object.freeze({
  REQUESTER: "requester",
  COORDINATOR: "coordinator",
  LIBRARIAN: "librarian",
  RESEARCHER: "researcher",
  ARCHITECT: "architect",
  PLANNER: "planner",
  WRITER: "writer",
  CRITIC: "critic",
  REVISER: "reviser",
  EVALUATOR: "evaluator",
  CONTINUITY: "continuity",
});

/**
 * Artifact lifecycles. RAW, EDIT and PUBLIC are distinct states (§1.1.2);
 * no workflow step may promote one into another implicitly.
 */
export const ARTIFACT_LIFECYCLE = Object.freeze({
  RAW: "RAW",
  EDIT: "EDIT",
  PUBLIC: "PUBLIC",
});

/** Author gate decisions. The author is the decision-maker (§1.1.1). */
export const AUTHOR_DECISION = Object.freeze({
  APPROVE: "approve",
  REJECT: "reject",
  REQUEST_CHANGES: "request-changes",
});

/** Author gate statuses. */
export const AUTHOR_GATE_STATUS = Object.freeze({
  PENDING: "PENDING",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  CHANGES_REQUESTED: "CHANGES_REQUESTED",
});

/** Data source modes (§1.1.7, §1.1.8). Demo data must always be labelled DEMO/MOCK. */
export const SOURCE_MODE = Object.freeze({
  DEMO: "demo",
  LIVE: "live",
});

/** Outline diagnostics (§3.3). Warnings only — never hard blockers. */
export const OUTLINE_DIAGNOSTIC = Object.freeze({
  EVENT_AS_L2_PHASE: "EVENT_AS_L2_PHASE",
  TOPIC_AS_STORY: "TOPIC_AS_STORY",
  MAIN_PLOT_ONLY: "MAIN_PLOT_ONLY",
  TIMELINE_QUOTA: "TIMELINE_QUOTA",
  CHAPTERIZATION_TOO_EARLY: "CHAPTERIZATION_TOO_EARLY",
  LEVEL_BY_LABEL_ONLY: "LEVEL_BY_LABEL_ONLY",
});

/** Maximum author-requested rework loops per gate before the gate blocks. */
export const MAX_GATE_REWORK_ATTEMPTS = 3;
