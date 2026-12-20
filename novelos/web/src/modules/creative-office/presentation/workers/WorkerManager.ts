/**
 * WorkerManager (spec §6.1).
 *
 * Worker sprite lifecycle: runtime-generated pixel-art textures (see
 * ./pixel-art.ts), spawn/move/idle, speech bubbles and selection. Workers
 * move only along paths handed in by the scene (A* paths from the
 * PathfindingService), so they never cross walls or furniture.
 *
 * A run has exactly ONE engine worker: the requester (role "requester",
 * name Tín), who carries the request from room to room. Department staff
 * are presentation-only NPCs owned by StaffManager, not workers.
 */
import { Phaser } from "../../infrastructure/phaser-runtime";
import type { WorkerRole } from "../../domain/workflow-types.mjs";
import { gridToIso } from "../../world/office-layout.mjs";
import type { GridTile } from "../../world/office-layout.mjs";
import { AnimationController } from "./AnimationController";
import { SpeechBubble } from "./SpeechBubble";
import {
  ROLE_NAMES,
  SPRITE_BASE_Y,
  resolveWorkerSprite,
} from "./pixel-art";

// Re-exported so existing importers keep working; the source of truth is pixel-art.ts.
export { ROLE_COLORS, ROLE_NAMES } from "./pixel-art";

const SELECTION_COLOR = 0xf5c542;
const REQUESTER_AURA_COLOR = 0xf5c542;
const REQUESTER_AURA_ALPHA = 0.16;
const SPOTLIGHT_AURA_ALPHA = 0.38;

interface WorkerRecord {
  id: string;
  role: WorkerRole;
  container: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  aura: Phaser.GameObjects.Ellipse | null;
  bubble: SpeechBubble;
  selectionRing: Phaser.GameObjects.Graphics;
  currentTile: GridTile;
  currentPath: GridTile[];
  walkTween: Phaser.Tweens.Tween | null;
  walkBob: Phaser.Tweens.Tween | null;
  idleTween: Phaser.Tweens.Tween | null;
  bubbleTimer: Phaser.Time.TimerEvent | null;
  walking: boolean;
  /** Seated on a visitor chair at a work point (standing everywhere else). */
  seated: boolean;
  bright: boolean;
  /** Guards the walk chain: a superseded walk's steps stop instead of fighting the new one. */
  walkToken: number;
}

export interface SpawnOptions {
  /** Name label override (ambient requesters get a name from a pool). */
  label?: string;
  /** Bright texture variant (the spotlight requester). */
  bright?: boolean;
}

export interface WorkerManagerOptions {
  reducedMotion: boolean;
  locale: "vi" | "en";
  onWorkerPointerDown: (workerId: string) => void;
}

export class WorkerManager {
  private workers = new Map<string, WorkerRecord>();
  private selectedId: string | null = null;
  private walkSequence = 0;
  private animator: AnimationController;
  private locale: "vi" | "en";
  private onWorkerPointerDown: (workerId: string) => void;

  constructor(
    private scene: Phaser.Scene,
    options: WorkerManagerOptions,
  ) {
    this.animator = new AnimationController(scene, options.reducedMotion);
    this.locale = options.locale;
    this.onWorkerPointerDown = options.onWorkerPointerDown;
  }

  hasWorker(workerId: string): boolean {
    return this.workers.has(workerId);
  }

  getWorkerTile(workerId: string): GridTile | null {
    return this.workers.get(workerId)?.currentTile ?? null;
  }

  getCurrentPath(workerId: string): GridTile[] | null {
    const worker = this.workers.get(workerId);
    if (!worker || worker.currentPath.length === 0) return null;
    return [...worker.currentPath];
  }

  getContainer(workerId: string): Phaser.GameObjects.Container | null {
    return this.workers.get(workerId)?.container ?? null;
  }

  /**
   * Create a worker sprite at a tile (no-op when the worker already exists).
   * The label defaults to the role name; ambient requesters pass their own
   * name so several concurrent requesters stay distinguishable.
   */
  spawn(workerId: string, role: WorkerRole, tile: GridTile, options: SpawnOptions = {}): void {
    if (this.workers.has(workerId)) return;
    const bright = options.bright ?? false;
    const resolved = resolveWorkerSprite(this.scene, role, "standing", bright);
    const point = gridToIso(tile.col, tile.row);
    const container = this.scene.add.container(point.x, point.y);
    const shadow = this.scene.add.ellipse(0, 1, 30, 9, 0x000000, 0.28);
    const sprite = this.scene.add
      .image(0, SPRITE_BASE_Y, resolved.key, resolved.frame)
      .setOrigin(0.5, 1)
      .setScale(resolved.scale);
    const label = this.scene.add
      .text(0, 7, options.label ?? ROLE_NAMES[role], {
        fontFamily: "Arial, sans-serif",
        fontSize: "10px",
        color: "#f5f0df",
        backgroundColor: "#172329",
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5, 0);
    const selectionRing = this.scene.add.graphics();
    selectionRing.lineStyle(2, SELECTION_COLOR, 1);
    selectionRing.strokeEllipse(0, 1, 36, 14);
    selectionRing.setVisible(false);
    const children: Phaser.GameObjects.GameObject[] = [selectionRing, shadow, sprite, label];
    let aura: Phaser.GameObjects.Ellipse | null = null;
    if (role === "requester") {
      // A soft gold aura under the protagonist so a requester is
      // unmistakable among the department staff; brighter for the spotlight.
      aura = this.scene.add.ellipse(
        0,
        1,
        40,
        16,
        REQUESTER_AURA_COLOR,
        bright ? SPOTLIGHT_AURA_ALPHA : REQUESTER_AURA_ALPHA,
      );
      children.unshift(aura);
    }
    container.add(children);
    container.setDepth(point.y);
    container.setSize(36, 78);
    container.setInteractive(
      new Phaser.Geom.Rectangle(-18, -54, 36, 78),
      Phaser.Geom.Rectangle.Contains,
    );
    container.on("pointerdown", () => this.onWorkerPointerDown(workerId));
    const bubble = new SpeechBubble(this.scene, container, this.locale);
    const record: WorkerRecord = {
      id: workerId,
      role,
      container,
      sprite,
      label,
      aura,
      bubble,
      selectionRing,
      currentTile: { ...tile },
      currentPath: [],
      walkTween: null,
      walkBob: null,
      idleTween: null,
      bubbleTimer: null,
      walking: false,
      seated: false,
      bright,
      walkToken: 0,
    };
    this.workers.set(workerId, record);
    record.idleTween = this.animator.startIdleBob(sprite);
  }

  /** Rename a worker's label (the spotlight requester becomes Tín again). */
  setLabel(workerId: string, text: string): void {
    this.workers.get(workerId)?.label.setText(text);
  }

  /** Switch a worker between the normal and bright variants (aura only — the atlas requester is one character). */
  setBright(workerId: string, bright: boolean): void {
    const worker = this.workers.get(workerId);
    if (!worker || worker.bright === bright) return;
    worker.bright = bright;
    this.refreshTexture(worker);
    if (worker.aura) {
      worker.aura.setAlpha(bright ? SPOTLIGHT_AURA_ALPHA : REQUESTER_AURA_ALPHA);
    }
  }

  /**
   * Sit a worker down on a visitor chair (or stand them back up). Called by
   * the scene when the requester arrives at a work point to work, and
   * cleared automatically when they walk again. Ignored mid-walk: the walk
   * owns the texture until arrival.
   */
  setSeated(workerId: string, seated: boolean): void {
    const worker = this.workers.get(workerId);
    if (!worker || worker.walking || worker.seated === seated) return;
    worker.seated = seated;
    this.refreshTexture(worker);
  }

  /** Apply the sprite for a worker's current pose and variant (atlas frame or procedural fallback). */
  private refreshTexture(worker: WorkerRecord): void {
    const resolved = resolveWorkerSprite(
      this.scene,
      worker.role,
      worker.seated ? "seated" : "standing",
      worker.bright,
    );
    worker.sprite.setTexture(resolved.key, resolved.frame);
    worker.sprite.setScale(resolved.scale);
  }

  /** Remove one worker (used when its run departs the office). */
  destroy(workerId: string): void {
    const worker = this.workers.get(workerId);
    if (!worker) return;
    if (this.selectedId === workerId) this.selectedId = null;
    this.destroyWorker(worker);
    this.workers.delete(workerId);
  }

  /** Walk along a path (start tile first). Calls onArrive when the last tile is reached. */
  walkTo(workerId: string, path: GridTile[], perTileMs: number, onArrive?: () => void): void {
    const worker = this.workers.get(workerId);
    if (!worker) return;
    this.stopWalking(workerId);
    worker.currentPath = [...path];
    // Stamp this walk: if a newer walk supersedes it, the old chain's
    // pending steps stop instead of fighting the new one for the container.
    const token = ++this.walkSequence;
    worker.walkToken = token;
    if (path.length <= 1) {
      this.arrive(worker);
      onArrive?.();
      return;
    }
    worker.walking = true;
    // Stand up the moment the walk starts: a seated figure must never
    // glide. The walk itself is a smooth glide with a gentle bob — no
    // stepping frames.
    worker.seated = false;
    this.refreshTexture(worker);
    if (worker.idleTween) {
      this.animator.stopIdleBob(worker.idleTween, worker.sprite, SPRITE_BASE_Y);
      worker.idleTween = null;
    }
    worker.walkBob = this.animator.startWalkBob(worker.sprite);
    const stepTo = (index: number): void => {
      if (!this.workers.has(workerId)) return;
      if (worker.walkToken !== token) return;
      if (index >= path.length) {
        this.arrive(worker);
        onArrive?.();
        return;
      }
      const tile = path[index];
      const point = gridToIso(tile.col, tile.row);
      worker.currentTile = { ...tile };
      worker.walkTween = this.scene.tweens.add({
        targets: worker.container,
        x: point.x,
        y: point.y,
        duration: perTileMs,
        ease: "Linear",
        onUpdate: () => worker.container.setDepth(worker.container.y),
        onComplete: () => stepTo(index + 1),
      });
    };
    stepTo(1);
  }

  /** Instantly place a worker at a tile (used by syncRun, never for live steps). */
  placeAt(workerId: string, tile: GridTile): void {
    const worker = this.workers.get(workerId);
    if (!worker) return;
    this.stopWalking(workerId);
    const point = gridToIso(tile.col, tile.row);
    worker.container.setPosition(point.x, point.y);
    worker.container.setDepth(point.y);
    worker.currentTile = { ...tile };
    worker.currentPath = [];
    // A placed worker stands; the scene seats them explicitly when the
    // placement is a work point with a running step.
    worker.seated = false;
    this.refreshTexture(worker);
    if (!worker.idleTween) {
      worker.idleTween = this.animator.startIdleBob(worker.sprite);
    }
  }

  setBubble(workerId: string, key: string | null): void {
    const worker = this.workers.get(workerId);
    if (!worker) return;
    worker.bubbleTimer?.remove(false);
    worker.bubbleTimer = null;
    worker.bubble.show(key);
  }

  /** Show a bubble that clears itself after `ms` (used for step completion). */
  showBubbleTemporarily(workerId: string, key: string, ms: number): void {
    const worker = this.workers.get(workerId);
    if (!worker) return;
    worker.bubbleTimer?.remove(false);
    worker.bubble.show(key);
    worker.bubbleTimer = this.scene.time.delayedCall(ms, () => {
      worker.bubbleTimer = null;
      worker.bubble.hide();
    });
  }

  select(workerId: string | null): void {
    if (this.selectedId) {
      this.workers.get(this.selectedId)?.selectionRing.setVisible(false);
    }
    this.selectedId = workerId;
    if (workerId) {
      this.workers.get(workerId)?.selectionRing.setVisible(true);
    }
  }

  setLocale(locale: "vi" | "en"): void {
    this.locale = locale;
    for (const worker of this.workers.values()) {
      worker.bubble.setLocale(locale);
    }
  }

  clearAll(): void {
    for (const worker of [...this.workers.values()]) {
      this.destroyWorker(worker);
    }
    this.workers.clear();
    this.selectedId = null;
  }

  private arrive(worker: WorkerRecord): void {
    worker.walking = false;
    worker.currentPath = [];
    worker.walkTween = null;
    this.animator.stopIdleBob(worker.walkBob, worker.sprite, SPRITE_BASE_Y);
    worker.walkBob = null;
    // Arrival always stands the worker up; the scene seats them again when
    // the arrival is a work point with a running step.
    worker.seated = false;
    this.refreshTexture(worker);
    if (!worker.idleTween) {
      worker.idleTween = this.animator.startIdleBob(worker.sprite);
    }
  }

  private stopWalking(workerId: string): void {
    const worker = this.workers.get(workerId);
    if (!worker || !worker.walking) return;
    // Invalidate the walk chain first: a tween completion that fires anyway
    // must not resume the superseded walk.
    worker.walkToken = ++this.walkSequence;
    worker.walkTween?.stop();
    worker.walkTween?.remove();
    worker.walkTween = null;
    worker.walking = false;
    this.animator.stopIdleBob(worker.walkBob, worker.sprite, SPRITE_BASE_Y);
    worker.walkBob = null;
    this.refreshTexture(worker);
    // Snap back to the last completed tile so the next path starts cleanly.
    const point = gridToIso(worker.currentTile.col, worker.currentTile.row);
    worker.container.setPosition(point.x, point.y);
    worker.container.setDepth(point.y);
  }

  private destroyWorker(worker: WorkerRecord): void {
    worker.walkTween?.stop();
    worker.walkTween?.remove();
    worker.walkBob?.stop();
    worker.walkBob?.remove();
    worker.idleTween?.stop();
    worker.idleTween?.remove();
    worker.bubbleTimer?.remove(false);
    worker.container.destroy(true);
  }
}
