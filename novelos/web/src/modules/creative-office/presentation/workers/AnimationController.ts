/**
 * AnimationController (spec §6.1).
 *
 * Bobbing for worker sprites. Workers GLIDE — they never step: the walk
 * animation used to alternate two leg frames, but the stepping looked
 * crude, so walking is now a smooth glide with a gentle bob and the
 * standing frame throughout. All motion is presentation-only and disabled
 * when the user prefers reduced motion (LANDING_PAGE_POLISH_PLAN: respect
 * prefers-reduced-motion).
 */
import { Phaser } from "../../infrastructure/phaser-runtime";

const IDLE_BOB_MS = 900;
const IDLE_BOB_OFFSET = 1.5;
const WALK_BOB_MS = 450;
const WALK_BOB_OFFSET = 1;

export class AnimationController {
  constructor(
    private scene: Phaser.Scene,
    private reducedMotion: boolean,
  ) {}

  /**
   * Gentle bob while gliding between tiles — quicker and smaller than the
   * idle bob, so motion reads without any stepping. Same shape as the idle
   * bob, so stopIdleBob stops it too.
   */
  startWalkBob(sprite: Phaser.GameObjects.Image): Phaser.Tweens.Tween | null {
    if (this.reducedMotion) return null;
    return this.scene.tweens.add({
      targets: sprite,
      y: sprite.y + WALK_BOB_OFFSET,
      duration: WALK_BOB_MS,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
  }

  /** Gentle vertical bob on the sprite (not the container, so walk tweens never conflict). */
  startIdleBob(sprite: Phaser.GameObjects.Image): Phaser.Tweens.Tween | null {
    if (this.reducedMotion) return null;
    return this.scene.tweens.add({
      targets: sprite,
      y: sprite.y + IDLE_BOB_OFFSET,
      duration: IDLE_BOB_MS,
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
  }

  /**
   * Faster, slightly bigger bob for department staff while their room is
   * working on the requester's step. Same shape as the idle bob, so
   * stopIdleBob stops it too.
   */
  startWorkingBob(sprite: Phaser.GameObjects.Image): Phaser.Tweens.Tween | null {
    if (this.reducedMotion) return null;
    return this.scene.tweens.add({
      targets: sprite,
      y: sprite.y + IDLE_BOB_OFFSET + 0.5,
      duration: Math.round(IDLE_BOB_MS / 2),
      yoyo: true,
      repeat: -1,
      ease: "Sine.easeInOut",
    });
  }

  stopIdleBob(tween: Phaser.Tweens.Tween | null, sprite: Phaser.GameObjects.Image, baseY: number): void {
    tween?.stop();
    tween?.remove();
    sprite.setY(baseY);
  }
}
