/**
 * StaffManager (spec §6.1).
 *
 * Department staff NPCs: every room has two staff members sitting on
 * backrest chairs at their desks, backs to the north wall, faces out into
 * the room. Staff are PRESENTATION-ONLY — they are not engine workers (a
 * run has exactly one engine worker, the requester) and they never take
 * part in workflow state. They are permanent: spawned once when the scene
 * boots and never cleared on WORKFLOW_CREATED.
 *
 * Staff are not selectable and not interactive: a click on a staff member
 * falls through to the scene's pointer handler, which resolves the click to
 * the staff member's room.
 *
 * While the requester works in a room, that room's staff show a "working"
 * state: a faster bob plus a small animated pencil mark above their head.
 */
import { Phaser } from "../../infrastructure/phaser-runtime";
import type { WorkerRole } from "../../domain/workflow-types.mjs";
import { getAllRoomRects, getStaffTiles, gridToIso } from "../../world/office-layout.mjs";
import { AnimationController } from "./AnimationController";
import { SPRITE_BASE_Y, resolveStaffSprite } from "./pixel-art";

/** Which department staffs each room (matches the step roles in workflow-definitions). The hall is staffed by a coordinator — the receptionist at the guidance counter. */
export const ROOM_DEPARTMENT_ROLE: Readonly<Record<string, WorkerRole>> = Object.freeze({
  hall: "coordinator",
  "02": "coordinator",
  "03": "librarian",
  "04": "researcher",
  "05": "researcher",
  "06": "architect",
  "07": "planner",
  "08": "writer",
  "09": "critic",
  "10": "reviser",
  "12": "continuity",
});

const PENCIL_Y = -56;
const PENCIL_COLOR = "#e8b93e";

interface StaffRecord {
  roomId: string;
  container: Phaser.GameObjects.Container;
  sprite: Phaser.GameObjects.Image;
  pencil: Phaser.GameObjects.Text;
  bobTween: Phaser.Tweens.Tween | null;
  pencilTween: Phaser.Tweens.Tween | null;
  working: boolean;
}

export interface StaffManagerOptions {
  reducedMotion: boolean;
}

export class StaffManager {
  private staff: StaffRecord[] = [];
  private animator: AnimationController;
  private reducedMotion: boolean;

  constructor(
    private scene: Phaser.Scene,
    options: StaffManagerOptions,
  ) {
    this.animator = new AnimationController(scene, options.reducedMotion);
    this.reducedMotion = options.reducedMotion;
  }

  /** Spawn two staff members per room, seated on backrest chairs. Called once at boot. */
  renderAll(): void {
    for (const rect of getAllRoomRects()) {
      const role = ROOM_DEPARTMENT_ROLE[rect.id];
      if (!role) continue;
      getStaffTiles(rect.id).forEach((tile, index) => {
        const point = gridToIso(tile.col, tile.row);
        const container = this.scene.add.container(point.x, point.y);
        const shadow = this.scene.add.ellipse(0, 1, 30, 9, 0x000000, 0.28);
        // One Kenney character per staff position (seated, feet at the
        // tile base); the desk in front hides the legs.
        const resolved = resolveStaffSprite(this.scene, rect.id, index, role);
        const sprite = this.scene.add
          .image(0, SPRITE_BASE_Y, resolved.key, resolved.frame)
          .setOrigin(0.5, 1)
          .setScale(resolved.scale);
        const pencil = this.scene.add
          .text(0, PENCIL_Y, "✎", {
            fontFamily: "Arial, sans-serif",
            fontSize: "14px",
            fontStyle: "bold",
            color: PENCIL_COLOR,
          })
          .setOrigin(0.5);
        pencil.setVisible(false);
        container.add([shadow, sprite, pencil]);
        container.setDepth(point.y);
        const record: StaffRecord = {
          roomId: rect.id,
          container,
          sprite,
          pencil,
          bobTween: null,
          pencilTween: null,
          working: false,
        };
        record.bobTween = this.animator.startIdleBob(sprite);
        this.staff.push(record);
      });
    }
  }

  /** Switch a room's staff between idle (gentle bob) and working (fast bob + pencil). */
  setRoomWorking(roomId: string, working: boolean): void {
    for (const record of this.staff) {
      if (record.roomId !== roomId || record.working === working) continue;
      record.working = working;
      this.animator.stopIdleBob(record.bobTween, record.sprite, SPRITE_BASE_Y);
      record.bobTween = null;
      record.pencilTween?.stop();
      record.pencilTween?.remove();
      record.pencilTween = null;
      if (working) {
        record.bobTween = this.animator.startWorkingBob(record.sprite);
        record.pencil.setVisible(true);
        record.pencil.setY(PENCIL_Y);
        if (!this.reducedMotion) {
          record.pencilTween = this.scene.tweens.add({
            targets: record.pencil,
            y: PENCIL_Y - 5,
            duration: 450,
            yoyo: true,
            repeat: -1,
            ease: "Sine.easeInOut",
          });
        }
      } else {
        record.pencil.setVisible(false);
        record.bobTween = this.animator.startIdleBob(record.sprite);
      }
    }
  }

  /** All staff back to idle (used when a run ends or is cleared). */
  setAllIdle(): void {
    for (const record of this.staff) {
      if (record.working) this.setRoomWorking(record.roomId, false);
    }
  }
}
