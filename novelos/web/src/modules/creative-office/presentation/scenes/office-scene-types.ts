/**
 * Contract between the Phaser presentation layer and the React shell.
 *
 * The scene renders workflow state; it never decides business rules (spec
 * §6.1). React owns the engine subscription and forwards each new event to
 * the scene via `applyEvent`. The scene owns sprites, tweens, bubbles, route
 * highlight and the camera.
 */
import type {
  WorkflowEventRecord,
  WorkflowRunState,
} from "../../domain/workflow-types.mjs";

export interface OfficeSceneCallbacks {
  onWorkerClick(workerId: string): void;
  onRoomClick(roomId: string): void;
  onGateClick(stepId: string): void;
}

export interface OfficeSceneHandle {
  /** React a single engine event (walk, work, bubble, gate marker, ...). */
  applyEvent(event: WorkflowEventRecord, run: WorkflowRunState): void;
  /**
   * Instantly sync the whole scene to a run's current state (no animation):
   * used when the user switches to viewing a past run in the TaskQueue.
   * Positions every worker at their current room's work point, sets bubbles
   * from current step statuses, and shows/hides the gate marker.
   */
  syncRun(run: WorkflowRunState): void;
  /**
   * Like syncRun, but for several runs at once (the landing showcase,
   * where several runs are in flight). Clears the scene first, then syncs
   * every given run.
   */
  syncRuns(runs: WorkflowRunState[]): void;
  /** Clear every run's scene state (workers, badges, markers, glows). */
  clearAllRuns(): void;
  /**
   * The spotlight run's requester renders bright (and is named Tín); the
   * previous spotlight reverts to its ambient name and normal body.
   * Pass null when no run is the spotlight.
   */
  setSpotlightRun(runId: string | null): void;
  /** Camera follows one worker. */
  follow(workerId: string): void;
  /** Camera back to the full-office overview. */
  reset(): void;
  /**
   * The main gate's position in canvas CSS pixels, for the DOM jump-in
   * effect. Null when the scene isn't ready or the gate is off-canvas.
   */
  getSpawnScreenPoint(): { x: number; y: number } | null;
  /**
   * Every room's label anchor in canvas CSS pixels, for the DOM room
   * labels (world-space text shrinks with the overview zoom and is
   * unreadable at full view). Points outside the visible canvas are
   * still returned; the overlay hides them. Empty before the game has
   * a size.
   */
  getRoomLabelPoints(): RoomLabelPoint[];
  /** Highlight the active route of one worker (null clears the highlight). */
  highlightRoute(workerId: string | null): void;
  /** Visually select one worker (ring marker; null clears). */
  selectWorker(workerId: string | null): void;
  /** Bubble language. */
  setLocale(locale: "vi" | "en"): void;
}

/** One room's DOM label anchor (canvas CSS pixels). */
export interface RoomLabelPoint {
  roomId: string;
  x: number;
  y: number;
  /** The room completed a step recently — show the ✓ on its label. */
  completed: boolean;
  /** The room's block group color, as a CSS hex string. */
  groupColor: string;
}

export interface CreateOfficeSceneOptions {
  parent: HTMLElement;
  locale: "vi" | "en";
  callbacks: OfficeSceneCallbacks;
  /**
   * One fixed framing, no user zoom: the wheel-zoom handler is not bound
   * and the camera always shows the whole office at the signboard frame
   * (the office fits the canvas below the DOM signboard band, and the
   * camera centers on that available area).
   * The landing showcase uses this; the studio keeps free zoom.
   */
  fixedZoom?: boolean;
  /**
   * The canvas background (the void around the isometric office).
   * Defaults to the studio panel colour ("#101820"). The landing
   * showcase passes the page background ("#06080b") so the office
   * blends into the page instead of sitting in a box.
   */
  backgroundColor?: string;
  /** Faint smoke drift around the foundation's edge (landing only). */
  smoke?: boolean;
}

export interface CreatedOfficeScene {
  handle: OfficeSceneHandle;
  destroy(): void;
}
