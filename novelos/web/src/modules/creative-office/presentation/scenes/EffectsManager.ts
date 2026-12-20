/**
 * EffectsManager (spec §7).
 *
 * Presentation-only effects for the office scene. Every effect is driven
 * by an engine event forwarded from React; none of them decides or
 * changes business state.
 *
 * Deliberately calm: the only event-driven effect is the route glow — a
 * dotted amber trail along the requester's A* path while they walk,
 * fading out after arrival. The step-complete sparkle burst and the
 * drifting dust motes were removed (2026-11-22): decoration that pulls
 * the eye away from the office itself. Completion is signalled by the
 * room's ✓ badge and the worker's bubble instead.
 *
 * The one ambient effect is the landing showcase's smoke: a faint drift
 * around the foundation's edge (one puff every few seconds per edge,
 * barely visible). It is opt-in (the studio has none) and skipped under
 * prefers-reduced-motion.
 *
 * Under prefers-reduced-motion the route glow is drawn statically and
 * cleared without a fade, and the smoke never starts.
 */
import { Phaser } from "../../infrastructure/phaser-runtime";
import {
  GRID_COLS,
  GRID_ROWS,
  TILE_H,
  TILE_W,
  WORLD_H,
  gridToIso,
} from "../../world/office-layout.mjs";
import type { GridTile } from "../../world/office-layout.mjs";

const ROUTE_GLOW_COLOR = 0xf5c542;
/** The generated smoke-puff texture (a soft radial gradient). */
const SMOKE_TEXTURE = "office-smoke";
const SMOKE_TEXTURE_SIZE = 64;

export interface EffectsManagerOptions {
  reducedMotion: boolean;
  /** Faint smoke drift around the foundation's edge (landing only). */
  smoke?: boolean;
}

export class EffectsManager {
  private routeGraphics: Phaser.GameObjects.Graphics;
  private routeFadeTween: Phaser.Tweens.Tween | null = null;
  private reducedMotion: boolean;

  constructor(
    private scene: Phaser.Scene,
    options: EffectsManagerOptions,
  ) {
    this.reducedMotion = options.reducedMotion;
    this.routeGraphics = scene.add.graphics();
    this.routeGraphics.setDepth(WORLD_H + 5);
    if (options.smoke && !this.reducedMotion) {
      this.startSmoke();
    }
  }

  /**
   * A breath of smoke around the foundation's edge: one emitter per
   * edge of the diamond, each releasing one faint puff every few
   * seconds. The puffs rise slowly, grow, and fade to nothing — never
   * a fog, never over the rooms (depth 2 sits above the floor and
   * below every structure, so the office itself stays clear).
   */
  private startSmoke(): void {
    if (!this.scene.textures.exists(SMOKE_TEXTURE)) {
      const graphics = this.scene.make.graphics({ x: 0, y: 0 });
      const center = SMOKE_TEXTURE_SIZE / 2;
      // Concentric circles, denser toward the centre: a soft puff.
      for (let radius = center; radius > 0; radius -= 4) {
        const alpha = 0.02 + 0.06 * (1 - radius / center);
        graphics.fillStyle(0xe8edf0, alpha);
        graphics.fillCircle(center, center, radius);
      }
      graphics.generateTexture(SMOKE_TEXTURE, SMOKE_TEXTURE_SIZE, SMOKE_TEXTURE_SIZE);
      graphics.destroy();
    }
    // The foundation's outer diamond (tile centres pushed out by half
    // a tile, like the stitch frame) — the smoke rises from its edge.
    const north = gridToIso(0, 0);
    const east = gridToIso(GRID_COLS - 1, 0);
    const south = gridToIso(GRID_COLS - 1, GRID_ROWS - 1);
    const west = gridToIso(0, GRID_ROWS - 1);
    const corners = [
      { x: north.x, y: north.y - TILE_H / 2 },
      { x: east.x + TILE_W / 2, y: east.y },
      { x: south.x, y: south.y + TILE_H / 2 },
      { x: west.x - TILE_W / 2, y: west.y },
    ];
    for (let i = 0; i < corners.length; i += 1) {
      const from = corners[i];
      const to = corners[(i + 1) % corners.length];
      // A random point along this edge (a custom zone source: the
      // emitter calls getRandomPoint to place each puff).
      const edgeSource = {
        getRandomPoint: (point: { x: number; y: number }) => {
          const t = Math.random();
          point.x = from.x + (to.x - from.x) * t;
          point.y = from.y + (to.y - from.y) * t;
        },
      };
      const emitter = this.scene.add.particles(0, 0, SMOKE_TEXTURE, {
        emitZone: { type: "random", source: edgeSource },
        frequency: 3000,
        quantity: 1,
        lifespan: 7000,
        speedX: { min: -6, max: 6 },
        speedY: { min: -16, max: -8 },
        scale: { start: 0.5, end: 2.2 },
        alpha: { start: 0.13, end: 0 },
      });
      emitter.setDepth(2);
    }
  }

  /** Dotted amber trail along a path (tile centers). Replaces any previous trail. */
  showRoute(path: GridTile[]): void {
    this.routeFadeTween?.stop();
    this.routeFadeTween?.remove();
    this.routeFadeTween = null;
    this.routeGraphics.clear();
    this.routeGraphics.setAlpha(1);
    this.routeGraphics.setVisible(true);
    for (const tile of path) {
      const point = gridToIso(tile.col, tile.row);
      // Soft halo + bright core so the trail reads as glowing.
      this.routeGraphics.fillStyle(ROUTE_GLOW_COLOR, 0.22);
      this.routeGraphics.fillCircle(point.x, point.y, 8);
      this.routeGraphics.fillStyle(ROUTE_GLOW_COLOR, 0.9);
      this.routeGraphics.fillCircle(point.x, point.y, 3);
    }
  }

  /** Fade the trail out after the requester arrives (instant clear under reduced motion). */
  fadeRoute(): void {
    if (this.reducedMotion) {
      this.clearRoute();
      return;
    }
    if (this.routeFadeTween) return;
    this.routeFadeTween = this.scene.tweens.add({
      targets: this.routeGraphics,
      alpha: 0,
      duration: 600,
      ease: "Cubic.easeOut",
      onComplete: () => {
        this.routeFadeTween = null;
        this.clearRoute();
      },
    });
  }

  clearRoute(): void {
    this.routeFadeTween?.stop();
    this.routeFadeTween?.remove();
    this.routeFadeTween = null;
    this.routeGraphics.clear();
    this.routeGraphics.setAlpha(1);
    this.routeGraphics.setVisible(false);
  }

}
