/**
 * OfficeScene (spec §6.1, §7).
 *
 * The Phaser presentation layer for the Creative Office Simulator. It renders
 * workflow state — one requester per run carrying the request from room to
 * room along real A* paths, department staff NPCs at their desks, speech
 * bubbles mapped from engine events, the author-gate marker, route highlight
 * and the camera — and never decides business rules. React owns the engine
 * subscription and forwards events via `applyEvent`; `syncRun`/`syncRuns`
 * instantly re-sync the scene to a run's (or several runs') current state
 * (no animation) when the scene remounts or the user switches runs.
 *
 * A run has exactly ONE engine worker: the requester (role "requester").
 * A step's `role` names the DEPARTMENT handling it; the room's staff are
 * presentation-only NPCs (StaffManager) and are never engine workers.
 *
 * The scene is multi-run native: several runs may be in flight at once
 * (the landing showcase), each with its own requester walking its own
 * path. Per-run state (active room, working room, gate marker) is keyed
 * by run id, so one run's events never disturb another's. When a run
 * ends, its requester walks out to the front gate and leaves.
 */
import { Phaser } from "../../infrastructure/phaser-runtime";
import { AUTHOR_DECISION, WORKFLOW_EVENT } from "../../domain/workflow-types.mjs";
import type {
  WorkflowEventRecord,
  WorkflowRunState,
  WorkflowStepState,
} from "../../domain/workflow-types.mjs";
import { getWorkflowDefinition } from "../../domain/workflow-definitions.mjs";
import {
  TILE_H,
  WORLD_H,
  WORLD_W,
  getAllRoomRects,
  getRoomRect,
  getSpawnTile,
  gridToIso,
  isoToGrid,
  roomAt,
} from "../../world/office-layout.mjs";
import type { GridTile } from "../../world/office-layout.mjs";
import { findPath } from "../../world/navigation/pathfinding.mjs";
import { RoomManager } from "../world/rooms/RoomManager";
import { WorkerManager } from "../workers/WorkerManager";
import { StaffManager } from "../workers/StaffManager";
import { loadOfficeAtlas } from "../workers/pixel-art";
import { EffectsManager } from "./EffectsManager";
import type {
  CreatedOfficeScene,
  CreateOfficeSceneOptions,
  OfficeSceneCallbacks,
  OfficeSceneHandle,
  RoomLabelPoint,
} from "./office-scene-types";

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 2.0;
/**
 * The fixed landing frame: the office fills the canvas below the DOM
 * signboard ("Phòng Sáng tác Văn học"). The zoom is the fit of the whole
 * office into the canvas minus the signboard band, and the camera centers
 * on that available area — so the framing adapts to the screen size
 * instead of shrinking the office by a fixed factor. The band mirrors
 * the signboard's CSS height (landing-stitch.css): ~65px plaque plus a
 * gap below it, slightly shorter on small screens where the title
 * shrinks (the 640px media query).
 */
const SIGNBOARD_BAND_PX = 80;
const SIGNBOARD_BAND_MOBILE_PX = 72;
const SIGNBOARD_MOBILE_MAX_WIDTH = 640;
/** The landing fit may zoom out further than the studio's wheel floor. */
const LANDING_MIN_ZOOM = 0.15;
/**
 * The DOM room label's screen height (office-room-labels.css: 13px text
 * at 1.4 line-height + 4px padding top/bottom + 1px border top/bottom),
 * plus the gap between the label and its room's north vertex. The label
 * anchor is offset by this height in world units at the current zoom,
 * so the label sits just above its room at any zoom.
 */
const ROOM_LABEL_HEIGHT_PX = 28;
const ROOM_LABEL_GAP_PX = 4;
const CLICK_THRESHOLD_PX = 6;
const WALK_MIN_PER_TILE_MS = 60;
const WALK_MAX_PER_TILE_MS = 140;
const GATE_WALK_PER_TILE_MS = 90;
/**
 * A requester RUNS in from the main gate: the pace fits the entrance run
 * into ~60% of the first step's duration (like a normal walk), but never
 * slower than this brisk floor — the gate is in the middle of the south
 * edge, so the entrance run to the great hall is short, and a fixed 45ms
 * would still arrive after the shortest first step had already finished.
 */
const ENTRANCE_MIN_PER_TILE_MS = 25;
/** A departing requester reaches the gate within about this long. */
const DEPART_BUDGET_MS = 2500;
const COMPLETED_BUBBLE_MS = 1200;
const DECISION_BUBBLE_MS = 2500;
const DEPART_FADE_MS = 500;
const ROUTE_COLOR = 0xf5c542;
const GATE_COLOR = 0xf5c542;
/** Names for ambient requesters (the spotlight requester is always Tín). */
const AMBIENT_NAMES = ["Hưng", "Mai", "Dũng", "Hạnh", "Khôi", "Lan", "Ngọc", "Sơn"] as const;
const SPOTLIGHT_NAME = "Tín";

type DownTarget =
  | { type: "worker"; id: string }
  | { type: "gate"; stepId: string }
  | null;

/**
 * All scene behaviour lives here so the factory only has to wire the Phaser
 * lifecycle (create/destroy) and queue handle calls until the scene is ready.
 */
class OfficeSceneController implements OfficeSceneHandle {
  private roomManager: RoomManager;
  private workerManager: WorkerManager;
  private staffManager: StaffManager;
  private effectsManager: EffectsManager;
  private routeGraphics: Phaser.GameObjects.Graphics;
  /** One gate marker per pending gate step (several runs may wait at once). */
  private gateMarkers = new Map<string, Phaser.GameObjects.Container>();
  private locale: "vi" | "en";
  /** Fixed framing (landing): no wheel zoom, camera stays at frameZoom(). */
  private fixedZoom: boolean;
  private downX = 0;
  private downY = 0;
  private downTarget: DownTarget = null;
  private panning = false;
  /** Per-run room state: run id -> room id. A room glows/works while any run is there. */
  private activeRooms = new Map<string, string>();
  private workingRooms = new Map<string, string>();
  private workingRoomSet = new Set<string>();
  /** worker id -> run id (the requester's run). */
  private workerRun = new Map<string, string>();
  /** run id -> ambient name label. */
  private runNames = new Map<string, string>();
  private nextAmbientName = 0;
  /** The spotlight run (the visitor's click): its requester is bright. */
  private spotlightRunId: string | null = null;
  /** Which worker's trail the shared route glow currently shows. */
  private routeOwnerId: string | null = null;
  private followedWorkerId: string | null = null;
  private selectedWorkerId: string | null = null;

  constructor(
    private scene: Phaser.Scene,
    options: CreateOfficeSceneOptions,
    private reducedMotion: boolean,
  ) {
    this.locale = options.locale;
    this.fixedZoom = options.fixedZoom ?? false;
    // No bounds yet: reset() (below) sets them from the current zoom, so
    // the office is centered instead of clamped to the world's corner.

    this.roomManager = new RoomManager(scene, { reducedMotion });
    this.roomManager.renderAll();
    this.staffManager = new StaffManager(scene, { reducedMotion });
    this.staffManager.renderAll();
    this.effectsManager = new EffectsManager(scene, {
      reducedMotion,
      smoke: options.smoke ?? false,
    });
    this.workerManager = new WorkerManager(scene, {
      reducedMotion,
      locale: this.locale,
      onWorkerPointerDown: (workerId) => {
        this.downTarget = { type: "worker", id: workerId };
      },
    });
    this.routeGraphics = scene.add.graphics();
    this.routeGraphics.setDepth(WORLD_H + 10);

    this.reset();
    // The canvas can start at the wrong size (late page layout, a window
    // resize while the tab was hidden): the overview zoom is computed from
    // the game size at boot, and without this the office stays small and
    // pushed to one side until something calls reset(). Re-frame on every
    // Phaser resize, unless the camera is following a worker.
    this.scene.scale.on("resize", this.handleResize, this);
    this.bindInput(options.callbacks);
  }

  // -- OfficeSceneHandle ----------------------------------------------------

  applyEvent(event: WorkflowEventRecord, run: WorkflowRunState): void {
    switch (event.eventType) {
      case WORKFLOW_EVENT.WORKFLOW_CREATED:
        // Multi-run native: a new run joins the office without disturbing
        // the runs already in flight. Its requester spawns on STEP_STARTED.
        break;
      case WORKFLOW_EVENT.STEP_STARTED:
        this.onStepStarted(event, run);
        break;
      case WORKFLOW_EVENT.STEP_COMPLETED:
        this.onStepCompleted(event, run);
        break;
      case WORKFLOW_EVENT.STEP_SKIPPED:
        // A skipped step means this run's requester never goes there;
        // nothing is running for this run, so its room state clears.
        this.setActiveRoom(run.id, null);
        this.setWorkingRoom(run.id, null);
        break;
      case WORKFLOW_EVENT.STEP_BLOCKED:
      case WORKFLOW_EVENT.STEP_FAILED:
        this.onStepBlockedOrFailed(event, run);
        break;
      case WORKFLOW_EVENT.AUTHOR_REVIEW_REQUIRED:
        this.onAuthorReviewRequired(event, run);
        break;
      case WORKFLOW_EVENT.AUTHOR_DECISION_RECEIVED:
        this.onAuthorDecisionReceived(event, run);
        break;
      case WORKFLOW_EVENT.WORKFLOW_COMPLETED:
        this.departRun(run);
        break;
      default:
        // STEP_READY and ARTIFACT_SAVED need no scene change.
        break;
    }
  }

  syncRun(run: WorkflowRunState): void {
    this.clearAll();
    this.syncOneRun(run);
  }

  syncRuns(runs: WorkflowRunState[]): void {
    this.clearAll();
    for (const run of runs) this.syncOneRun(run);
  }

  /** Instantly sync one run's current state (no animation). */
  private syncOneRun(run: WorkflowRunState): void {
    // A run has exactly one engine worker: the requester.
    const requester = run.workers[0];
    if (requester) {
      const tile = this.roomManager.assignWorkPoint(requester.id, requester.currentRoom);
      this.ensureRequester(run, requester.id, tile);
      const step = requester.currentStep
        ? run.steps.find((candidate) => candidate.id === requester.currentStep)
        : undefined;
      if (step) {
        // An instant sync places the requester at the work point already,
        // so they sit — whatever the step's status, they are at the desk.
        this.workerManager.setSeated(requester.id, true);
        if (step.status === "RUNNING") {
          const definition = this.findStepDefinition(run, step.id);
          this.workerManager.setBubble(
            requester.id,
            definition?.bubbleKey ?? requester.displayMessageKey,
          );
          this.setActiveRoom(run.id, step.roomId);
          this.setWorkingRoom(run.id, step.roomId);
        } else if (step.status === "WAITING") {
          this.workerManager.setBubble(requester.id, "author-review.WAITING");
          this.setActiveRoom(run.id, step.roomId);
        } else if (step.status === "BLOCKED") {
          this.workerManager.setBubble(requester.id, "generic.BLOCKED");
        } else if (step.status === "FAILED") {
          this.workerManager.setBubble(requester.id, "generic.FAILED");
        }
      }
    }
    for (const step of run.steps) {
      if (step.status === "COMPLETED") {
        this.roomManager.setRoomCompleted(step.roomId, true);
      }
    }
    const pendingGate = run.gates.find((gate) => gate.status === "PENDING");
    if (pendingGate) {
      const step = run.steps.find((candidate) => candidate.id === pendingGate.stepId);
      if (step) {
        this.showGateMarker(pendingGate.stepId, step.roomId);
        this.setActiveRoom(run.id, step.roomId);
      }
    }
  }

  /** Clear every run's scene state (workers, badges, markers, glows). */
  clearAllRuns(): void {
    this.clearAll();
  }

  /**
   * The spotlight run's requester renders bright (and is named Tín); the
   * previous spotlight reverts to its ambient name and normal body.
   * Pass null when no run is the spotlight.
   */
  setSpotlightRun(runId: string | null): void {
    if (this.spotlightRunId === runId) return;
    const previous = this.spotlightRunId;
    this.spotlightRunId = runId;
    if (previous) {
      const workerId = this.workerIdForRun(previous);
      if (workerId && this.workerManager.hasWorker(workerId)) {
        this.workerManager.setBright(workerId, false);
        this.workerManager.setLabel(workerId, this.nameForRun(previous));
      }
    }
    if (runId) {
      const workerId = this.workerIdForRun(runId);
      if (workerId && this.workerManager.hasWorker(workerId)) {
        this.workerManager.setBright(workerId, true);
        this.workerManager.setLabel(workerId, SPOTLIGHT_NAME);
      }
    }
  }

  follow(workerId: string): void {
    const container = this.workerManager.getContainer(workerId);
    if (!container) return;
    this.followedWorkerId = workerId;
    const lerp = this.reducedMotion ? 1 : 0.08;
    // The overview never sets camera bounds (see reset), so a follow has
    // nothing to drop — removeBounds stays as a safeguard so a follow is
    // never clamped by a bounds set anywhere else.
    this.scene.cameras.main.removeBounds();
    this.scene.cameras.main.startFollow(container, true, lerp, lerp);
  }

  reset(): void {
    this.followedWorkerId = null;
    const camera = this.scene.cameras.main;
    const scale = this.scene.scale;
    camera.stopFollow();
    // Sync the camera viewport to the game size: Phaser does NOT resize
    // cameras when the game resizes, so the viewport can be stale (it was
    // 1135x449 — the display size — while the game was 1918x758, which
    // put the scroll ~660 world px off). The scroll is computed from the
    // game size, never from the camera's own width/height.
    camera.setSize(scale.width, scale.height);
    camera.setZoom(this.frameZoom());
    // NO camera bounds, ever. Phaser's preRender clamps the scroll through
    // clampX/clampY, which use displayWidth = width/zoom and the formula
    // bx = bounds.x + (dw - width)/2. When the viewport (in world units)
    // is WIDER than the bounds — the normal zoomed-out overview — that
    // range collapses to a single point and preRender reverts the scroll
    // every frame. The overview scroll is set directly below and nothing
    // else moves it, so bounds add nothing but that fight. removeBounds
    // clears any bounds set elsewhere before the scroll is set.
    camera.removeBounds();
    // Center by setting the scroll directly. Phaser's scroll is NOT the
    // world coordinate of the view's top-left: the world point at the
    // screen center is the midPoint, scroll + (width/2, height/2) — in
    // SCREEN pixels, NOT divided by the zoom (verified live 2026-11-22
    // via getWorldPoint: with scroll (-532,-136) the screen center showed
    // world (427,244), not (1088,505)). So centering divides NOTHING by
    // the zoom: scroll = center - viewport/2. Dividing by the zoom was
    // the bug that pushed the office right and down and left the left
    // rooms' labels floating over empty space. The band term DOES divide
    // by the zoom: it is a screen offset (half the signboard band) turned
    // into world units, so the world center sits half a band below the
    // screen center and the office fills the frame under the signboard.
    const centerY = WORLD_H / 2 - this.signboardBandPx() / 2 / camera.zoom;
    camera.scrollX = WORLD_W / 2 - scale.width / 2;
    camera.scrollY = centerY - scale.height / 2;
  }

  /**
   * Re-frame the overview when the canvas size changes (see the resize
   * listener in the constructor). While following a worker the camera is
   * left alone — the follow keeps the worker centered on its own.
   */
  private handleResize(): void {
    if (this.followedWorkerId !== null) return;
    this.reset();
  }

  /**
   * A world point in game pixels (before the canvas CSS scale). Phaser's
   * scroll is NOT the world coordinate of the view's top-left: the world
   * point at the screen center is the midPoint, scroll + (width/2,
   * height/2) in screen pixels — so the projection goes through the
   * midPoint, not through the scroll alone. The naive
   * (world - scroll) * zoom puts every DOM overlay ~390px left and
   * ~155px up of its room at overview zoom (verified live 2026-11-22).
   */
  private worldToGamePoint(worldX: number, worldY: number): { x: number; y: number } {
    const camera = this.scene.cameras.main;
    const game = this.scene.scale;
    const midX = camera.scrollX + game.width / 2;
    const midY = camera.scrollY + game.height / 2;
    return {
      x: (worldX - midX) * camera.zoom + game.width / 2,
      y: (worldY - midY) * camera.zoom + game.height / 2,
    };
  }

  /**
   * The main gate's position in canvas CSS pixels, for the DOM jump-in
   * effect (a requester leaps from a button to the gate). Null when the
   * gate is outside the visible canvas (camera panned away).
   */
  getSpawnScreenPoint(): { x: number; y: number } | null {
    const spawn = getSpawnTile();
    const world = gridToIso(spawn.col, spawn.row);
    const game = this.scene.scale;
    const canvas = this.scene.sys.game.canvas;
    const rect = canvas.getBoundingClientRect();
    if (game.width === 0 || game.height === 0) return null;
    const point = this.worldToGamePoint(world.x, world.y);
    const x = point.x * (rect.width / game.width);
    const y = point.y * (rect.height / game.height);
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) return null;
    return { x, y };
  }

  /**
   * Every room's label anchor in canvas CSS pixels, for the DOM room
   * labels. The anchor is the same point the old in-canvas label used
   * (above the room's north corner); the DOM label's top edge sits on
   * it and the label hangs down toward its own room. Points outside
   * the visible canvas are still returned; the overlay hides them.
   */
  getRoomLabelPoints(): RoomLabelPoint[] {
    const camera = this.scene.cameras.main;
    const game = this.scene.scale;
    const canvas = this.scene.sys.game.canvas;
    const rect = canvas.getBoundingClientRect();
    if (game.width === 0 || game.height === 0) return [];
    const scaleX = rect.width / game.width;
    const scaleY = rect.height / game.height;
    return getAllRoomRects().map((room) => {
      // The label centers on the room's horizontal middle — the midpoint
      // of the north and south vertices. The old anchor sat on the north
      // vertex, 1.5 tiles west of the middle, so every label looked
      // shifted left of its room.
      const north = gridToIso(room.col, room.row);
      const south = gridToIso(room.col + room.w - 1, room.row + room.h - 1);
      const worldX = (north.x + south.x) / 2;
      // The label hangs down to the room's north vertex: the offset is
      // the label's own screen height plus a small gap, converted to
      // world units at the current zoom.
      const worldY = north.y - TILE_H / 2 - (ROOM_LABEL_HEIGHT_PX + ROOM_LABEL_GAP_PX) / camera.zoom;
      const point = this.worldToGamePoint(worldX, worldY);
      return {
        roomId: room.id,
        x: point.x * scaleX,
        y: point.y * scaleY,
        completed: this.roomManager.isRoomCompleted(room.id),
        groupColor: `#${this.roomManager.getGroupColor(room.id).toString(16).padStart(6, "0")}`,
      };
    });
  }

  highlightRoute(workerId: string | null): void {
    this.clearRouteHighlight();
    if (!workerId) return;
    const path = this.workerManager.getCurrentPath(workerId);
    if (!path || path.length < 2) return;
    const points = path.map((tile) => gridToIso(tile.col, tile.row));
    this.routeGraphics.lineStyle(3, ROUTE_COLOR, 0.9);
    this.routeGraphics.beginPath();
    this.routeGraphics.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) {
      this.routeGraphics.lineTo(points[i].x, points[i].y);
    }
    this.routeGraphics.strokePath();
    const last = points[points.length - 1];
    this.routeGraphics.lineStyle(2, ROUTE_COLOR, 0.9);
    this.routeGraphics.strokeCircle(last.x, last.y, 12);
  }

  selectWorker(workerId: string | null): void {
    this.selectedWorkerId = workerId;
    this.workerManager.select(workerId);
  }

  setLocale(locale: "vi" | "en"): void {
    this.locale = locale;
    this.workerManager.setLocale(locale);
  }

  // -- Event reactions ------------------------------------------------------

  private onStepStarted(event: WorkflowEventRecord, run: WorkflowRunState): void {
    const step = this.findStep(run, event.stepId);
    const workerId = this.payloadString(event, "workerId") ?? step?.workerId ?? null;
    const roomId = this.payloadString(event, "roomId") ?? step?.roomId ?? null;
    if (!workerId || !roomId) return;
    // The payload `role` is the step's DEPARTMENT, not the worker's role:
    // the only engine worker is the requester, who walks to that department.
    // The requester walks from wherever they currently are — never back to
    // the gate between rooms (the spawn tile is only for a first appearance).
    this.ensureRequester(run, workerId);
    const workPoint = this.roomManager.assignWorkPoint(workerId, roomId);
    const definition = this.findStepDefinition(run, event.stepId);
    const workerState = run.workers.find((worker) => worker.id === workerId);
    this.workerManager.setBubble(
      workerId,
      definition?.bubbleKey ?? workerState?.displayMessageKey ?? null,
    );
    this.setActiveRoom(run.id, roomId);
    this.setWorkingRoom(run.id, roomId);
    // A worker standing at the gate just spawned: they RUN in. Whoever
    // arrives at a work point sits down on the visitor chair to work.
    const from = this.workerManager.getWorkerTile(workerId);
    const spawn = getSpawnTile();
    const fromGate = from !== null && from.col === spawn.col && from.row === spawn.row;
    this.walkWorkerTo(workerId, workPoint, definition?.durationMs ?? 3000, {
      fast: fromGate,
      onArrive: () => this.workerManager.setSeated(workerId, true),
    });
  }

  private onStepCompleted(event: WorkflowEventRecord, run: WorkflowRunState): void {
    const step = this.findStep(run, event.stepId);
    if (!step?.workerId) return;
    // Completion is signalled by the room's ✓ badge (on its DOM label)
    // and the "completed" bubble — no sparkle burst.
    this.roomManager.setRoomCompleted(step.roomId, true);
    this.setActiveRoom(run.id, null);
    this.setWorkingRoom(run.id, null);
    this.workerManager.showBubbleTemporarily(
      step.workerId,
      "generic.COMPLETED",
      COMPLETED_BUBBLE_MS,
    );
  }

  private onStepBlockedOrFailed(event: WorkflowEventRecord, run: WorkflowRunState): void {
    const step = this.findStep(run, event.stepId);
    if (!step) return;
    const key =
      event.eventType === WORKFLOW_EVENT.STEP_BLOCKED ? "generic.BLOCKED" : "generic.FAILED";
    let workerId = step.workerId;
    if (!workerId) {
      // The step never started, so the engine assigned no worker. The
      // requester walked to the room and got stuck there.
      const stuckWorkerId = run.workers[0]?.id ?? `${run.id}:requester`;
      workerId = stuckWorkerId;
      this.ensureRequester(run, workerId);
      const tile = this.roomManager.assignWorkPoint(workerId, step.roomId);
      this.walkWorkerAtPace(workerId, tile, GATE_WALK_PER_TILE_MS, () =>
        this.workerManager.setSeated(stuckWorkerId, true),
      );
    }
    this.workerManager.setBubble(workerId, key);
    this.setActiveRoom(run.id, null);
    this.setWorkingRoom(run.id, null);
  }

  private onAuthorReviewRequired(event: WorkflowEventRecord, run: WorkflowRunState): void {
    const step = this.findStep(run, event.stepId);
    if (!step?.workerId) return;
    const workerId = step.workerId;
    this.ensureRequester(run, workerId);
    const workPoint = this.roomManager.assignWorkPoint(workerId, step.roomId);
    const definition = this.findStepDefinition(run, event.stepId);
    this.workerManager.setBubble(
      workerId,
      definition?.bubbleKey ?? "author-review.WAITING",
    );
    // Gate steps have no work duration, so walk at a fixed comfortable pace.
    // The requester waits seated on the visitor chair for the decision.
    this.walkWorkerAtPace(workerId, workPoint, GATE_WALK_PER_TILE_MS, () =>
      this.workerManager.setSeated(workerId, true),
    );
    this.showGateMarker(step.id, step.roomId);
    // The requester waits here (glow on), but nobody is working (staff idle).
    this.setActiveRoom(run.id, step.roomId);
    this.setWorkingRoom(run.id, null);
  }

  private onAuthorDecisionReceived(event: WorkflowEventRecord, run: WorkflowRunState): void {
    const step = this.findStep(run, event.stepId);
    this.hideGateMarker(event.stepId);
    this.setActiveRoom(run.id, null);
    if (!step?.workerId) return;
    const decision = this.payloadString(event, "decision");
    if (decision === AUTHOR_DECISION.APPROVE) {
      this.workerManager.showBubbleTemporarily(
        step.workerId,
        "author-decision.APPROVED",
        DECISION_BUBBLE_MS,
      );
    } else if (decision === AUTHOR_DECISION.REJECT) {
      this.workerManager.showBubbleTemporarily(
        step.workerId,
        "author-decision.REJECTED",
        DECISION_BUBBLE_MS,
      );
    } else {
      this.workerManager.setBubble(step.workerId, null);
    }
  }

  /**
   * A finished run's requester leaves the office: walk out to the front
   * gate, fade, and remove the worker. The run's room and gate state clear
   * immediately; other runs are untouched.
   */
  private departRun(run: WorkflowRunState): void {
    this.setActiveRoom(run.id, null);
    this.setWorkingRoom(run.id, null);
    for (const gate of run.gates) this.hideGateMarker(gate.stepId);
    const workerId = run.workers[0]?.id ?? this.workerIdForRun(run.id);
    if (this.spotlightRunId === run.id) this.spotlightRunId = null;
    this.runNames.delete(run.id);
    if (!workerId || !this.workerManager.hasWorker(workerId)) return;
    this.roomManager.release(workerId);
    this.workerManager.setBubble(workerId, null);
    this.workerRun.delete(workerId);
    const from = this.workerManager.getWorkerTile(workerId);
    const path = from ? findPath(from, getSpawnTile()) : null;
    if (path && path.length > 1) {
      // Departures are paced to a fixed budget: the gate is in the middle
      // of the south edge, so a fixed 90ms/tile would make a requester
      // from the far rooms walk out for ~5s after their run already finished.
      const steps = path.length - 1;
      const perTile = Phaser.Math.Clamp(
        DEPART_BUDGET_MS / steps,
        ENTRANCE_MIN_PER_TILE_MS,
        GATE_WALK_PER_TILE_MS,
      );
      this.workerManager.walkTo(workerId, path, perTile, () => this.removeWorker(workerId));
    } else {
      this.removeWorker(workerId);
    }
  }

  private removeWorker(workerId: string): void {
    if (this.followedWorkerId === workerId) {
      this.followedWorkerId = null;
      this.reset();
    }
    if (this.selectedWorkerId === workerId) {
      this.selectedWorkerId = null;
      this.workerManager.select(null);
      this.clearRouteHighlight();
    }
    if (this.routeOwnerId === workerId) {
      this.routeOwnerId = null;
      this.effectsManager.clearRoute();
    }
    const container = this.workerManager.getContainer(workerId);
    if (!container || this.reducedMotion) {
      this.workerManager.destroy(workerId);
      return;
    }
    this.scene.tweens.add({
      targets: container,
      alpha: 0,
      duration: DEPART_FADE_MS,
      ease: "Cubic.easeOut",
      onComplete: () => this.workerManager.destroy(workerId),
    });
  }

  /**
   * Spawn a run's requester at the front gate if it does not exist yet,
   * and record which run it belongs to. The spotlight requester spawns
   * bright and named Tín; ambient requesters take a name from the pool.
   * An existing worker is never respawned or moved — the requester keeps
   * walking from wherever they are.
   */
  private ensureRequester(
    run: WorkflowRunState,
    workerId: string,
    tile: GridTile = getSpawnTile(),
  ): void {
    this.workerRun.set(workerId, run.id);
    if (this.workerManager.hasWorker(workerId)) return;
    const isSpotlight = this.spotlightRunId === run.id;
    this.workerManager.spawn(workerId, "requester", tile, {
      label: isSpotlight ? SPOTLIGHT_NAME : this.nameForRun(run.id),
      bright: isSpotlight,
    });
  }

  private nameForRun(runId: string): string {
    let name = this.runNames.get(runId);
    if (!name) {
      name = AMBIENT_NAMES[this.nextAmbientName % AMBIENT_NAMES.length];
      this.nextAmbientName += 1;
      this.runNames.set(runId, name);
    }
    return name;
  }

  private workerIdForRun(runId: string): string | null {
    for (const [workerId, owner] of this.workerRun) {
      if (owner === runId) return workerId;
    }
    return null;
  }

  // -- Room state (glow + staff working) -------------------------------------

  /** One run's active room; a room glows while any run is active there. */
  private setActiveRoom(runId: string, roomId: string | null): void {
    const previous = this.activeRooms.get(runId) ?? null;
    if (previous === roomId) return;
    if (roomId) this.activeRooms.set(runId, roomId);
    else this.activeRooms.delete(runId);
    this.roomManager.setActiveRooms(new Set(this.activeRooms.values()));
  }

  /** One run's working room; staff work while any run works in their room. */
  private setWorkingRoom(runId: string, roomId: string | null): void {
    const previous = this.workingRooms.get(runId) ?? null;
    if (previous === roomId) return;
    if (roomId) this.workingRooms.set(runId, roomId);
    else this.workingRooms.delete(runId);
    const next = new Set(this.workingRooms.values());
    for (const room of this.workingRoomSet) {
      if (!next.has(room)) this.staffManager.setRoomWorking(room, false);
    }
    for (const room of next) {
      if (!this.workingRoomSet.has(room)) this.staffManager.setRoomWorking(room, true);
    }
    this.workingRoomSet = next;
  }

  // -- Movement -------------------------------------------------------------

  /**
   * Walk a worker to a tile. Total walk time is capped at 60% of the step's
   * simulated duration so the worker arrives before the step completes.
   * The route glows while walking and fades after arrival. `fast` is the
   * entrance run from the main gate: same ~60%-of-step fit as a normal
   * walk, but with a much brisker floor so the run from the gate still
   * arrives in time. `onArrive` runs when the worker reaches the goal —
   * including when they were already there.
   */
  private walkWorkerTo(
    workerId: string,
    goal: GridTile,
    stepDurationMs: number,
    options: { fast?: boolean; onArrive?: () => void } = {},
  ): void {
    const from = this.workerManager.getWorkerTile(workerId) ?? getSpawnTile();
    const path = findPath(from, goal);
    if (!path || path.length <= 1) {
      this.workerManager.placeAt(workerId, goal);
      options.onArrive?.();
      return;
    }
    const steps = path.length - 1;
    const minPerTile = options.fast ? ENTRANCE_MIN_PER_TILE_MS : WALK_MIN_PER_TILE_MS;
    const perTile = Phaser.Math.Clamp(
      (stepDurationMs * 0.6) / steps,
      minPerTile,
      WALK_MAX_PER_TILE_MS,
    );
    this.walkPath(workerId, path, perTile, options.onArrive);
  }

  /** Walk a worker to a tile at a fixed pace (gates, blocked steps). */
  private walkWorkerAtPace(
    workerId: string,
    goal: GridTile,
    perTileMs: number,
    onArrive?: () => void,
  ): void {
    const from = this.workerManager.getWorkerTile(workerId) ?? getSpawnTile();
    const path = findPath(from, goal);
    if (!path || path.length <= 1) {
      this.workerManager.placeAt(workerId, goal);
      onArrive?.();
      return;
    }
    this.walkPath(workerId, path, perTileMs, onArrive);
  }

  /**
   * Walk a worker along a path with the route glow. The glow is a single
   * shared trail: it follows the spotlight run's walks when a spotlight
   * exists, and the latest walk otherwise. It fades only when the walk
   * that owns it arrives, so one walker's arrival never erases another's
   * trail mid-walk.
   */
  private walkPath(
    workerId: string,
    path: GridTile[],
    perTileMs: number,
    onArrive?: () => void,
  ): void {
    const runId = this.workerRun.get(workerId);
    const showGlow = this.spotlightRunId === null || runId === this.spotlightRunId;
    if (showGlow) {
      this.effectsManager.showRoute(path);
      this.routeOwnerId = workerId;
    }
    this.workerManager.walkTo(workerId, path, perTileMs, () => {
      if (showGlow && this.routeOwnerId === workerId) {
        this.routeOwnerId = null;
        this.effectsManager.fadeRoute();
      }
      onArrive?.();
    });
  }

  // -- Gate marker ----------------------------------------------------------

  private showGateMarker(stepId: string, roomId: string): void {
    if (this.gateMarkers.has(stepId)) return;
    const rect = getRoomRect(roomId);
    if (!rect) return;
    const center = gridToIso(rect.col + 4, rect.row + 2);
    const container = this.scene.add.container(center.x, center.y - 72);
    const diamond = this.scene.add.graphics();
    diamond.fillStyle(GATE_COLOR, 1);
    diamond.fillPoints(
      [
        { x: 0, y: -14 },
        { x: 12, y: 0 },
        { x: 0, y: 14 },
        { x: -12, y: 0 },
      ],
      true,
    );
    diamond.lineStyle(2, 0x7a5a10, 1);
    diamond.strokePoints(
      [
        { x: 0, y: -14 },
        { x: 12, y: 0 },
        { x: 0, y: 14 },
        { x: -12, y: 0 },
      ],
      true,
    );
    const label = this.scene.add
      .text(0, 0, "!", {
        fontFamily: "Arial, sans-serif",
        fontSize: "14px",
        fontStyle: "bold",
        color: "#1c2126",
      })
      .setOrigin(0.5);
    container.add([diamond, label]);
    container.setDepth(WORLD_H + 50);
    container.setSize(28, 28);
    container.setInteractive(
      new Phaser.Geom.Rectangle(-14, -14, 28, 28),
      Phaser.Geom.Rectangle.Contains,
    );
    container.on("pointerdown", () => {
      this.downTarget = { type: "gate", stepId };
    });
    // Static marker — no bob/scale loop. It is an interactive author-gate
    // control; it must be readable, not dancing.
    this.gateMarkers.set(stepId, container);
  }

  private hideGateMarker(stepId: string | null): void {
    if (!stepId) return;
    const marker = this.gateMarkers.get(stepId);
    if (!marker) return;
    marker.destroy(true);
    this.gateMarkers.delete(stepId);
  }

  private hideAllGateMarkers(): void {
    for (const marker of this.gateMarkers.values()) marker.destroy(true);
    this.gateMarkers.clear();
  }

  // -- Helpers ---------------------------------------------------------------

  /**
   * Clear every run's scene state. The requesters, badges, route and gate
   * markers go; the department staff stay (they are permanent NPCs, not
   * run state).
   */
  private clearAll(): void {
    this.workerManager.clearAll();
    this.roomManager.clearAssignments();
    this.roomManager.clearCompletedBadges();
    this.clearRouteHighlight();
    this.effectsManager.clearRoute();
    this.hideAllGateMarkers();
    this.workerManager.select(null);
    this.activeRooms.clear();
    this.workingRooms.clear();
    for (const room of this.workingRoomSet) this.staffManager.setRoomWorking(room, false);
    this.workingRoomSet.clear();
    this.roomManager.setActiveRooms([]);
    this.workerRun.clear();
    this.runNames.clear();
    this.spotlightRunId = null;
    this.routeOwnerId = null;
    this.followedWorkerId = null;
    this.selectedWorkerId = null;
  }

  private clearRouteHighlight(): void {
    this.routeGraphics.clear();
  }

  private overviewZoom(): number {
    const scale = this.scene.scale;
    return Phaser.Math.Clamp(
      Math.min(scale.width / WORLD_W, scale.height / WORLD_H),
      MIN_ZOOM,
      MAX_ZOOM,
    );
  }

  /**
   * The zoom reset() and the resize re-frame use. With fixedZoom the
   * office fits the canvas below the signboard band (the whole office
   * stays visible, on a phone as on a desktop); otherwise the full
   * fit zoom.
   */
  private frameZoom(): number {
    if (!this.fixedZoom) return this.overviewZoom();
    const scale = this.scene.scale;
    const availableHeight = Math.max(scale.height - this.signboardBandPx(), 1);
    return Phaser.Math.Clamp(
      Math.min(scale.width / WORLD_W, availableHeight / WORLD_H),
      LANDING_MIN_ZOOM,
      MAX_ZOOM,
    );
  }

  /** The signboard band in screen pixels (0 when the studio shows no board). */
  private signboardBandPx(): number {
    if (!this.fixedZoom) return 0;
    return this.scene.scale.width <= SIGNBOARD_MOBILE_MAX_WIDTH
      ? SIGNBOARD_BAND_MOBILE_PX
      : SIGNBOARD_BAND_PX;
  }

  private findStep(run: WorkflowRunState, stepId: string | null): WorkflowStepState | undefined {
    if (!stepId) return undefined;
    return run.steps.find((step) => step.id === stepId);
  }

  private findStepDefinition(run: WorkflowRunState, stepId: string | null) {
    if (!stepId) return undefined;
    return getWorkflowDefinition(run.taskType).steps.find((step) => step.id === stepId);
  }

  private payloadString(event: WorkflowEventRecord, key: string): string | null {
    const value = event.payload[key];
    return typeof value === "string" ? value : null;
  }

  private bindInput(callbacks: OfficeSceneCallbacks): void {
    const camera = this.scene.cameras.main;

    this.scene.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.downX = pointer.x;
      this.downY = pointer.y;
      this.panning = false;
    });

    this.scene.input.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      if (!pointer.isDown) return;
      const moved = Math.hypot(pointer.x - this.downX, pointer.y - this.downY);
      if (!this.panning && moved > CLICK_THRESHOLD_PX) {
        this.panning = true;
        this.downTarget = null;
      }
      if (this.panning) {
        this.followedWorkerId = null;
        camera.stopFollow();
        camera.scrollX -= (pointer.x - pointer.prevPosition.x) / camera.zoom;
        camera.scrollY -= (pointer.y - pointer.prevPosition.y) / camera.zoom;
      }
    });

    const handlePointerUp = (pointer: Phaser.Input.Pointer): void => {
      const wasPanning = this.panning;
      this.panning = false;
      const target = this.downTarget;
      this.downTarget = null;
      if (wasPanning) return;
      if (Math.hypot(pointer.x - this.downX, pointer.y - this.downY) > CLICK_THRESHOLD_PX) {
        return;
      }
      if (target?.type === "worker") {
        callbacks.onWorkerClick(target.id);
        return;
      }
      if (target?.type === "gate") {
        callbacks.onGateClick(target.stepId);
        return;
      }
      const worldPoint = camera.getWorldPoint(pointer.x, pointer.y);
      const tile = isoToGrid(worldPoint.x, worldPoint.y);
      const roomId = roomAt(tile.col, tile.row);
      if (roomId) callbacks.onRoomClick(roomId);
    };
    this.scene.input.on("pointerup", handlePointerUp);
    this.scene.input.on("pointerupoutside", handlePointerUp);

    // Wheel zoom only in the studio: the landing showcase keeps one fixed
    // framing (a visitor scrolling the page must never zoom the office).
    if (!this.fixedZoom) {
      this.scene.input.on(
        "wheel",
        (pointer: Phaser.Input.Pointer, _objects: unknown, _dx: number, dy: number) => {
          this.followedWorkerId = null;
          camera.stopFollow();
          const before = camera.getWorldPoint(pointer.x, pointer.y);
          const next = Phaser.Math.Clamp(camera.zoom - dy * 0.001, MIN_ZOOM, MAX_ZOOM);
          camera.setZoom(next);
          // No bounds to update: the overview never sets any (Phaser's
          // clamp fights the framing — see reset). The scroll adjustment
          // below keeps the world point under the pointer in place.
          const after = camera.getWorldPoint(pointer.x, pointer.y);
          camera.scrollX += before.x - after.x;
          camera.scrollY += before.y - after.y;
        },
      );
    }
  }
}

export function createOfficeScene(options: CreateOfficeSceneOptions): CreatedOfficeScene {
  const reducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let controller: OfficeSceneController | null = null;
  let ready = false;
  let destroyed = false;
  const pending: Array<() => void> = [];

  const runWhenReady = (fn: () => void): void => {
    if (destroyed) return;
    if (ready) fn();
    else pending.push(fn);
  };

  class OfficePhaserScene extends Phaser.Scene {
    constructor() {
      super("CreativeOffice");
    }

    create(): void {
      // The sprite atlas loads first (async, embedded base64 + JSON —
      // see loadOfficeAtlas). The office renders with it when ready, or
      // with the procedural fallback sprites when it fails. Calls that
      // arrive before ready stay queued (runWhenReady).
      loadOfficeAtlas(this).then(() => {
        if (destroyed) return;
        controller = new OfficeSceneController(this, options, reducedMotion);
        ready = true;
        const queued = pending.splice(0);
        for (const fn of queued) fn();
      });
    }
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: options.parent,
    backgroundColor: options.backgroundColor ?? "#101820",
    scene: OfficePhaserScene,
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: "100%",
      height: "100%",
    },
    render: { antialias: false, pixelArt: true },
    input: {
      activePointers: 2,
      // Phaser prevents the default wheel behaviour on the canvas by
      // default, which traps the page scroll whenever the pointer is
      // over the office. The landing showcase has fixed framing and no
      // use for the wheel, so let it through to the page; the studio
      // keeps wheel zoom, so it keeps the default.
      mouse: { preventDefaultWheel: !options.fixedZoom },
    },
  });

  const handle: OfficeSceneHandle = {
    applyEvent: (event, run) => runWhenReady(() => controller?.applyEvent(event, run)),
    syncRun: (run) => runWhenReady(() => controller?.syncRun(run)),
    syncRuns: (runs) => runWhenReady(() => controller?.syncRuns(runs)),
    clearAllRuns: () => runWhenReady(() => controller?.clearAllRuns()),
    setSpotlightRun: (runId) => runWhenReady(() => controller?.setSpotlightRun(runId)),
    follow: (workerId) => runWhenReady(() => controller?.follow(workerId)),
    reset: () => runWhenReady(() => controller?.reset()),
    getSpawnScreenPoint: () =>
      ready && controller ? controller.getSpawnScreenPoint() : null,
    getRoomLabelPoints: () =>
      ready && controller ? controller.getRoomLabelPoints() : [],
    highlightRoute: (workerId) => runWhenReady(() => controller?.highlightRoute(workerId)),
    selectWorker: (workerId) => runWhenReady(() => controller?.selectWorker(workerId)),
    setLocale: (locale) => runWhenReady(() => controller?.setLocale(locale)),
  };

  return {
    handle,
    destroy: () => {
      destroyed = true;
      pending.length = 0;
      controller = null;
      game.destroy(true);
    },
  };
}
