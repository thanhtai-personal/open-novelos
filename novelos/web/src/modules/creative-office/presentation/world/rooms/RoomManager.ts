/**
 * RoomManager (spec §6.1).
 *
 * Owns the static isometric rendering of the office — floor tiles, room
 * floors, walls, furniture, shelves and plants — and the work-point
 * assignment for workers (first free work point per room; the door tile
 * when the room is full). It renders layout data from
 * world/office-layout.mjs; it never invents geometry.
 *
 * Room NAME labels are NOT drawn here: world-space text shrinks with the
 * overview zoom (20px rendered at ~11px on screen and was unreadable, and
 * labels overlapped each other and the speech bubbles). Labels are DOM
 * overlays in OfficeCanvas, positioned from the scene's
 * getRoomLabelPoints(); this manager only tracks each room's completion
 * state (exposed via isRoomCompleted) so the DOM label can show its ✓.
 *
 * It also owns the room-level effects: the static gold outline of the
 * rooms where a requester is working. All of these are presentation-only
 * and driven by the scene controller from engine events.
 *
 * No entrance animation, no pulsing: the office appears at once and stays
 * calm — the workers' walking is the only motion. The one exception is
 * the jade-slip shimmer in room 04: a ngọc giản is an orb with light
 * shimmering inside (Tran's explicit description), so its cores breathe
 * slowly. Under reduced motion they stay still.
 *
 * Xianxia decor: every room has an incense burner and one signature piece
 * matching its function (a guidance counter for the great hall, a pill
 * furnace for research, jade-slip shelves for the motif vault). The hall
 * also has two canteen tables where staff sit drinking tea and coffee.
 * Decor tiles are blocked in the layout, so walkers route around them.
 *
 * Depth rule: every object sorts by the iso y of its base, so south objects
 * (closer to the viewer) paint over north objects.
 */
import { Phaser } from "../../../infrastructure/phaser-runtime";
import { getOfficeRoom } from "../../../domain/office-rooms.mjs";
import { OFFICE_ATLAS_KEY } from "../../workers/pixel-art";
import {
  GRID_COLS,
  GRID_ROWS,
  TILE_H,
  TILE_W,
  WALL_HEIGHT,
  GREAT_HALL_ROOM_ID,
  getAllRoomRects,
  getChairTiles,
  getDecorTiles,
  getDoorTile,
  getFurnitureTiles,
  getGardenBench,
  getGardenRect,
  getGardenTrees,
  getGateTiles,
  getGreatHallRect,
  getGreatHallTreeTile,
  getPerimeterWallTiles,
  getRoomRect,
  getWorkPoints,
  gridToIso,
  roomAt,
} from "../../../world/office-layout.mjs";
import type { ChairTile, GridTile, IsoPoint, RoomRect } from "../../../world/office-layout.mjs";

const FLOOR_A = 0x1a2830;
const FLOOR_B = 0x1d2c35;
const CORRIDOR_A = 0x24333d;
const CORRIDOR_B = 0x27363f;
const GARDEN_A = 0x22382a;
const GARDEN_B = 0x253d2d;
const WALL_SW = 0x465c66;
const WALL_SE = 0x2e4049;
const WALL_BACK_SW = 0x33454f;
const WALL_BACK_SE = 0x2a3a42;
const DOOR_THRESHOLD = 0xd9a441;
const DESK_TOP = 0x8a6a48;
const DESK_LEFT = 0x6b5136;
const DESK_RIGHT = 0x57412a;
const CABINET_TOP = 0x7a6a52;
const CABINET_LEFT = 0x5f5340;
const CABINET_RIGHT = 0x4c4233;

/**
 * Atlas furniture (Antahonist office kit + ThirdAngle chairs). Scales are
 * tuned so the furniture reads against the 40px seated staff: the desk
 * (62x52 native) at 0.6 rises ~31px, hiding the sitter's legs while the
 * head and torso stay visible above it; the monitor sits on the desk
 * surface, offset east so it never covers the sitter's face.
 */
const DESK_FRAME = "desk";
const DESK_SCALE = 0.6;
const MONITOR_FRAME = "monitor";
const MONITOR_SCALE = 0.35;
const MONITOR_DX = 14;
const MONITOR_SURFACE_Y = 24;
const CHAIR_FRAME = "chair";
const CHAIR_SCALE = 0.85;
const CHAIR_BACK_FRAME = "chair-ne";
const CHAIR_BACK_SCALE = 0.8;
const SHELF_TOP = 0x6e5638;
const SHELF_LEFT = 0x57432a;
const SHELF_RIGHT = 0x46361f;
const BOOK_COLORS = [0xb0563f, 0x5d8f9a, 0xd9a441, 0x648b72];
const CHAIR_TOP = 0x8f5f36;
const CHAIR_FRONT = 0x6e4526;
const CHAIR_DARK = 0x4a2c14;
const GATE_STONE_TOP = 0x6b7c86;
const GATE_STONE_LEFT = 0x4e5f68;
const GATE_STONE_RIGHT = 0x3d4b53;
const GATE_GOLD = 0xd4aa66;
const POT_COLOR = 0x9a5f43;
const FOLIAGE_A = 0x4e7a52;
const FOLIAGE_B = 0x648b5f;
const ACTIVE_GLOW_COLOR = 0xf5c542;
const STITCH_GOLD = 0xecc079;
const CHRISTMAS_GREEN = 0x3e7a44;
const CHRISTMAS_GREEN_DARK = 0x2f6234;
const CHRISTMAS_RED = 0xd23c2f;
const CHRISTMAS_SNOW = 0xf2f4f6;
const CHRISTMAS_TRUNK = 0x6b4a2a;
/** The great hall's carpet: warm burgundy, snow-free. */
const HALL_CARPET_A = 0x4a2a26;
const HALL_CARPET_B = 0x422420;
const JADE_BODY = 0x5aa88a;
const JADE_CORE = 0xe8fff2;
const JADE_HALO = 0x72c4a9;
const BRONZE = 0x8a6a3a;
const BRONZE_LIGHT = 0xa8824a;
const DARK_WOOD = 0x4a3220;
const BANNER_RED = 0x8a2f2a;
const MIRROR_GLASS = 0xb8d4e0;
const STONE_GRAY = 0x6b7c86;
const PAPER_CREAM = 0xf5f2ea;

interface Assignment {
  roomId: string;
  tile: GridTile;
}

function tileKey(tile: GridTile): string {
  return `${tile.col},${tile.row}`;
}

/** Diamond corners of a tile centered at (x, y). */
function diamond(x: number, y: number, halfW: number, halfH: number): Array<{ x: number; y: number }> {
  return [
    { x, y: y - halfH },
    { x: x + halfW, y },
    { x, y: y + halfH },
    { x: x - halfW, y },
  ];
}

/** The four corners of a room's floor outline (north, east, south, west). */
function roomOutline(rect: RoomRect): Array<{ x: number; y: number }> {
  const north = gridToIso(rect.col, rect.row);
  const south = gridToIso(rect.col + rect.w - 1, rect.row + rect.h - 1);
  const west = gridToIso(rect.col, rect.row + rect.h - 1);
  const east = gridToIso(rect.col + rect.w - 1, rect.row);
  return [
    { x: north.x, y: north.y - TILE_H / 2 },
    { x: east.x + TILE_W / 2, y: east.y },
    { x: south.x, y: south.y + TILE_H / 2 },
    { x: west.x - TILE_W / 2, y: west.y },
  ];
}

export interface RoomManagerOptions {
  reducedMotion: boolean;
}

/**
 * Completion state fades away on its own so the ambient showcase never
 * fills up with stale ✓ badges (the DOM label reads it via
 * isRoomCompleted).
 */
const BADGE_TTL_MS = 25000;

export class RoomManager {
  private assignments = new Map<string, Assignment>();
  private glowGraphics: Phaser.GameObjects.Graphics | null = null;
  private completedRooms = new Set<string>();
  private badgeTimers = new Map<string, Phaser.Time.TimerEvent>();
  private reducedMotion: boolean;
  /** One shimmer layer per jade-orb location in room 04, keyed by place. */
  private jadeShimmerByKey = new Map<string, Phaser.GameObjects.Graphics>();

  constructor(
    private scene: Phaser.Scene,
    options: RoomManagerOptions,
  ) {
    this.reducedMotion = options.reducedMotion;
  }

  /** Draw the whole office: floor, rooms, walls, furniture, gate, hall, garden. */
  renderAll(): void {
    this.renderFloor();
    this.renderStitchFrame();
    this.renderPerimeterWalls();
    this.renderGate();
    this.renderGreatHall();
    this.renderGarden();
    const rects = getAllRoomRects();
    rects.forEach((rect) => {
      this.renderRoom(rect);
    });
  }

  /**
   * The perimeter wall: the foundation-edge tiles that carry a wall,
   * closing the gaps the rooms leave (the corridor mouths and the hall's
   * south edge east of the gate). Where a room touches the edge, the
   * room's own outer wall is the perimeter wall, so those tiles are not
   * drawn here — the gate gap (cols 18-20, row 17) stays open.
   *
   * Shading follows the light angle (light from the southwest, the same
   * light as the room walls): the southwest-facing faces are lighter
   * (WALL_SW / WALL_BACK_SW), the southeast-facing faces darker
   * (WALL_SE / WALL_BACK_SE). Back walls (north, west) are half height
   * so the interior stays visible; front walls (south, east) are full
   * height. The south and west walls cast a short shadow onto the floor
   * to their northeast (the shadow direction); the north and east
   * walls' shadows fall outside the office, so they are not drawn.
   */
  private renderPerimeterWalls(): void {
    const halfHeight = Math.round(WALL_HEIGHT / 2);
    const shadow = this.scene.add.graphics();
    shadow.setDepth(1);
    for (const tile of getPerimeterWallTiles()) {
      const point = gridToIso(tile.col, tile.row);
      const segment = this.scene.add.graphics();
      if (tile.edge === "north") {
        // The top-right edge of the tile (like a room's back-right wall).
        segment.setDepth(point.y - TILE_H / 2);
        this.wallSegment(
          segment,
          point.x,
          point.y - TILE_H / 2,
          point.x + TILE_W / 2,
          point.y,
          halfHeight,
          WALL_BACK_SE,
        );
      } else if (tile.edge === "east") {
        // The bottom-right edge of the tile (like a room's front-right wall).
        segment.setDepth(point.y + TILE_H / 2);
        this.wallSegment(
          segment,
          point.x,
          point.y + TILE_H / 2,
          point.x + TILE_W / 2,
          point.y,
          WALL_HEIGHT,
          WALL_SE,
        );
      } else if (tile.edge === "south") {
        // The bottom-left edge of the tile (like a room's front-left wall).
        segment.setDepth(point.y + TILE_H / 2);
        this.wallSegment(
          segment,
          point.x - TILE_W / 2,
          point.y,
          point.x,
          point.y + TILE_H / 2,
          WALL_HEIGHT,
          WALL_SW,
        );
        // The wall's shadow falls northeast, onto the hall floor.
        this.wallShadow(
          shadow,
          point.x - TILE_W / 2,
          point.y,
          point.x,
          point.y + TILE_H / 2,
        );
      } else {
        // The top-left edge of the tile (like a room's back-left wall).
        segment.setDepth(point.y - TILE_H / 2);
        this.wallSegment(
          segment,
          point.x,
          point.y - TILE_H / 2,
          point.x - TILE_W / 2,
          point.y,
          halfHeight,
          WALL_BACK_SW,
        );
        // The wall's shadow falls northeast, onto the corridor floor.
        this.wallShadow(
          shadow,
          point.x,
          point.y - TILE_H / 2,
          point.x - TILE_W / 2,
          point.y,
        );
      }
    }
  }

  /**
   * A wall's cast shadow: a short dark parallelogram on the floor,
   * offset northeast from the wall's base edge (the light comes from
   * the southwest). Kept faint so the floor stays readable.
   */
  private wallShadow(
    graphics: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
  ): void {
    const offsetX = 8;
    const offsetY = -4;
    graphics.fillStyle(0x06080b, 0.22);
    graphics.fillPoints(
      [
        { x: x1, y: y1 },
        { x: x2, y: y2 },
        { x: x2 + offsetX, y: y2 + offsetY },
        { x: x1 + offsetX, y: y1 + offsetY },
      ],
      true,
    );
  }

  /**
   * A dashed gold "stitch" border around the office floor, with a small
   * diamond at each corner — the landing theme's embroidery motif, drawn
   * inside the canvas. Static geometry, no animation.
   */
  private renderStitchFrame(): void {
    const inset = 14;
    const north = gridToIso(0, 0);
    const east = gridToIso(GRID_COLS - 1, 0);
    const south = gridToIso(GRID_COLS - 1, GRID_ROWS - 1);
    const west = gridToIso(0, GRID_ROWS - 1);
    // Outer diamond corners (tile centers pushed out by half a tile),
    // pulled slightly inward so the dashes sit on the floor.
    const corners = [
      { x: north.x, y: north.y - TILE_H / 2 + inset },
      { x: east.x + TILE_W / 2 - inset, y: east.y },
      { x: south.x, y: south.y + TILE_H / 2 - inset },
      { x: west.x - TILE_W / 2 + inset, y: west.y },
    ];
    const graphics = this.scene.add.graphics();
    graphics.setDepth(1);
    graphics.lineStyle(2, STITCH_GOLD, 0.55);
    // The stitch border opens at the main gate: no dashes near the gate
    // mouth in the middle of the south edge.
    const gate = getGateTiles();
    const gatePoint = gridToIso(gate.spawn.col, gate.spawn.row);
    // Dashed edges: short stitches with gaps.
    const dash = 14;
    const gap = 10;
    for (let i = 0; i < corners.length; i += 1) {
      const from = corners[i];
      const to = corners[(i + 1) % corners.length];
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      const length = Math.hypot(dx, dy);
      const ux = dx / length;
      const uy = dy / length;
      let travelled = 0;
      while (travelled < length) {
        const end = Math.min(travelled + dash, length);
        const midX = from.x + (ux * (travelled + end)) / 2;
        const midY = from.y + (uy * (travelled + end)) / 2;
        const crossesGate = Math.hypot(midX - gatePoint.x, midY - gatePoint.y) < 80;
        if (!crossesGate) {
          graphics.lineBetween(
            from.x + ux * travelled,
            from.y + uy * travelled,
            from.x + ux * end,
            from.y + uy * end,
          );
        }
        travelled = end + gap;
      }
    }
    // Corner diamonds.
    graphics.fillStyle(STITCH_GOLD, 0.85);
    for (const corner of corners) {
      graphics.fillPoints(diamond(corner.x, corner.y, 7, 4), true);
    }
  }

  /**
   * The main entrance gate in the middle of the south edge: two tall
   * stone pillars with gold caps flanking the spawn tile along the edge,
   * a gold beam across the top, a gold threshold under the spawn, a
   * Christmas wreath hanging from the beam, and snow caps on the pillars.
   */
  private renderGate(): void {
    const gate = getGateTiles();
    const spawnPoint = gridToIso(gate.spawn.col, gate.spawn.row);
    const threshold = this.scene.add.graphics();
    threshold.setDepth(spawnPoint.y - 1);
    threshold.fillStyle(GATE_GOLD, 0.35);
    threshold.fillPoints(diamond(spawnPoint.x, spawnPoint.y, 26, 13), true);
    threshold.lineStyle(1.5, GATE_GOLD, 0.7);
    threshold.strokePoints(diamond(spawnPoint.x, spawnPoint.y, 26, 13), true);
    const structure = this.scene.add.graphics();
    const tops: Array<{ x: number; y: number }> = [];
    let maxY = 0;
    for (const pillar of gate.pillars) {
      const point = gridToIso(pillar.col, pillar.row);
      maxY = Math.max(maxY, point.y);
      this.isoBox(
        structure,
        point.x,
        point.y,
        14,
        7,
        40,
        GATE_STONE_TOP,
        GATE_STONE_LEFT,
        GATE_STONE_RIGHT,
      );
      structure.fillStyle(GATE_GOLD, 1);
      structure.fillPoints(diamond(point.x, point.y - 42, 9, 4.5), true);
      // A snow cap on the gold cap.
      structure.fillStyle(CHRISTMAS_SNOW, 0.95);
      structure.fillPoints(diamond(point.x, point.y - 44, 8, 4), true);
      tops.push({ x: point.x, y: point.y - 42 });
    }
    structure.setDepth(maxY + 1);
    structure.lineStyle(7, GATE_GOLD, 0.95);
    structure.lineBetween(tops[0].x, tops[0].y, tops[1].x, tops[1].y);
    const midX = (tops[0].x + tops[1].x) / 2;
    const midY = (tops[0].y + tops[1].y) / 2;
    structure.fillStyle(GATE_GOLD, 1);
    structure.fillPoints(diamond(midX, midY, 12, 6), true);
    // A Christmas wreath hanging from the beam's center: a green ring
    // with three red berries, on a short gold string.
    structure.lineStyle(1.5, GATE_GOLD, 0.9);
    structure.lineBetween(midX, midY + 4, midX, midY + 12);
    structure.lineStyle(3.5, CHRISTMAS_GREEN, 1);
    structure.strokeCircle(midX, midY + 19, 7);
    structure.fillStyle(CHRISTMAS_RED, 1);
    structure.fillCircle(midX - 4, midY + 16, 1.8);
    structure.fillCircle(midX + 4, midY + 16, 1.8);
    structure.fillCircle(midX, midY + 23, 1.8);
  }

  /**
   * The great hall (the open space between rooms 10 and 12, down to the
   * gate — no plot of its own, and the only space bigger than a room):
   * a gold outline around the carpeted lobby, the Christmas tree, the
   * guidance counter and the incense burner (drawn through the hall's
   * decor tiles), the two canteen tables, and the receptionist's,
   * visitors' and tea-drinkers' chairs. The hall is open — no walls of
   * its own, the two rooms' side walls are its walls where they run
   * alongside it — so renderRoom skips it and this method draws all
   * of it. Static — no twinkle.
   */
  private renderGreatHall(): void {
    const hall = getGreatHallRect();
    const graphics = this.scene.add.graphics();
    graphics.setDepth(1);
    const north = gridToIso(hall.col, hall.row);
    const east = gridToIso(hall.col + hall.w - 1, hall.row);
    const south = gridToIso(hall.col + hall.w - 1, hall.row + hall.h - 1);
    const west = gridToIso(hall.col, hall.row + hall.h - 1);
    graphics.lineStyle(1.5, GATE_GOLD, 0.55);
    graphics.strokePoints(
      [
        { x: north.x, y: north.y - TILE_H / 2 },
        { x: east.x + TILE_W / 2, y: east.y },
        { x: south.x, y: south.y + TILE_H / 2 },
        { x: west.x - TILE_W / 2, y: west.y },
      ],
      true,
    );
    this.renderChristmasTree();
    const hallRect = getRoomRect(GREAT_HALL_ROOM_ID);
    if (hallRect) {
      this.renderChairs(hallRect);
      this.renderRoomDecor(hallRect);
    }
  }

  /**
   * The garden on the old guidance room's plot: three trees and a stone
   * bench on the lawn. Static. The tree and bench tiles are blocked in
   * the layout, so walkers stroll around them.
   */
  private renderGarden(): void {
    for (const tree of getGardenTrees()) {
      const point = gridToIso(tree.col, tree.row);
      const graphics = this.scene.add.graphics();
      graphics.setDepth(point.y);
      // Trunk + three stacked foliage puffs, with a snow dusting on top.
      this.isoBox(graphics, point.x, point.y, 6, 3, 8, CHRISTMAS_TRUNK, 0x553a20, 0x46301a);
      graphics.fillStyle(FOLIAGE_A, 1);
      graphics.fillCircle(point.x, point.y - 16, 9);
      graphics.fillStyle(FOLIAGE_B, 1);
      graphics.fillCircle(point.x - 6, point.y - 12, 6);
      graphics.fillCircle(point.x + 6, point.y - 12, 6);
      graphics.fillStyle(CHRISTMAS_SNOW, 0.85);
      graphics.fillCircle(point.x, point.y - 21, 4);
    }
    const bench = getGardenBench();
    const benchPoint = gridToIso(bench.col, bench.row);
    const benchGraphics = this.scene.add.graphics();
    benchGraphics.setDepth(benchPoint.y);
    this.isoBox(
      benchGraphics,
      benchPoint.x,
      benchPoint.y,
      22,
      11,
      8,
      0x8a8f96,
      0x6e737a,
      0x5b6067,
    );
    benchGraphics.fillStyle(CHRISTMAS_SNOW, 0.7);
    benchGraphics.fillPoints(diamond(benchPoint.x, benchPoint.y - 8, 11, 5.5), true);
  }

  /**
   * The Christmas tree in the middle of the great hall: a brown trunk,
   * three stacked green layers, a gold star, red and gold ornaments, and
   * two wrapped gifts at the base. Its tile is blocked in the layout,
   * so walkers route around it. Static — no twinkle.
   */
  private renderChristmasTree(): void {
    const tree = getGreatHallTreeTile();
    const point = gridToIso(tree.col, tree.row);
    const graphics = this.scene.add.graphics();
    graphics.setDepth(point.y);
    // Trunk.
    this.isoBox(graphics, point.x, point.y, 6, 3, 6, CHRISTMAS_TRUNK, 0x553a20, 0x46301a);
    // Three layers, each a green diamond a little smaller and higher.
    const layers = [
      { y: point.y - 10, halfW: 17, halfH: 8.5, color: CHRISTMAS_GREEN_DARK },
      { y: point.y - 19, halfW: 13, halfH: 6.5, color: CHRISTMAS_GREEN },
      { y: point.y - 27, halfW: 9, halfH: 4.5, color: CHRISTMAS_GREEN },
    ];
    for (const layer of layers) {
      graphics.fillStyle(layer.color, 1);
      graphics.fillPoints(diamond(point.x, layer.y, layer.halfW, layer.halfH), true);
    }
    // Gold star on top.
    graphics.fillStyle(GATE_GOLD, 1);
    graphics.fillPoints(diamond(point.x, point.y - 34, 4, 6), true);
    graphics.fillPoints(diamond(point.x, point.y - 34, 6, 3), true);
    // Ornaments: red and gold dots on the layers.
    graphics.fillStyle(CHRISTMAS_RED, 1);
    graphics.fillCircle(point.x - 9, point.y - 11, 1.8);
    graphics.fillCircle(point.x + 7, point.y - 20, 1.8);
    graphics.fillCircle(point.x - 3, point.y - 28, 1.6);
    graphics.fillStyle(GATE_GOLD, 1);
    graphics.fillCircle(point.x + 9, point.y - 11, 1.8);
    graphics.fillCircle(point.x - 6, point.y - 20, 1.8);
    // Two wrapped gifts at the base, with gold ribbon crosses.
    this.isoBox(graphics, point.x - 16, point.y + 2, 6, 3, 6, CHRISTMAS_RED, 0xa32d23, 0x8c261d);
    graphics.fillStyle(GATE_GOLD, 1);
    graphics.fillRect(point.x - 17, point.y - 5, 2, 6);
    this.isoBox(graphics, point.x + 15, point.y + 3, 5, 2.5, 5, 0x5d8f9a, 0x476e77, 0x3a5a62);
    graphics.fillStyle(GATE_GOLD, 1);
    graphics.fillRect(point.x + 14, point.y - 3, 2, 5);
  }

  /** First free work point in a room; the door tile when the room is full. */
  assignWorkPoint(workerId: string, roomId: string): GridTile {
    this.release(workerId);
    const taken = new Set<string>();
    for (const assignment of this.assignments.values()) {
      if (assignment.roomId === roomId) taken.add(tileKey(assignment.tile));
    }
    const points = getWorkPoints(roomId);
    const free = points.find((point) => !taken.has(tileKey(point)));
    const tile = free ?? getDoorTile(roomId) ?? { col: 6, row: 7 };
    this.assignments.set(workerId, { roomId, tile });
    return tile;
  }

  release(workerId: string): void {
    this.assignments.delete(workerId);
  }

  clearAssignments(): void {
    this.assignments.clear();
  }

  getAssignedTile(workerId: string): GridTile | null {
    return this.assignments.get(workerId)?.tile ?? null;
  }

  /**
   * A steady gold outline around every room where a requester is
   * currently working (an empty set clears it). One shared graphics.
   * Static — the earlier version pulsed, which pulled the eye away from
   * the workers themselves.
   */
  setActiveRooms(roomIds: Iterable<string>): void {
    if (!this.glowGraphics) {
      this.glowGraphics = this.scene.add.graphics();
      this.glowGraphics.setDepth(2);
    }
    this.glowGraphics.clear();
    const rects = [...roomIds]
      .map((roomId) => getRoomRect(roomId))
      .filter((rect): rect is NonNullable<typeof rect> => rect !== undefined);
    if (rects.length === 0) {
      this.glowGraphics.setVisible(false);
      return;
    }
    for (const rect of rects) {
      const outline = roomOutline(rect);
      this.glowGraphics.fillStyle(ACTIVE_GLOW_COLOR, 0.07);
      this.glowGraphics.fillPoints(outline, true);
      this.glowGraphics.lineStyle(3, ACTIVE_GLOW_COLOR, 1);
      this.glowGraphics.strokePoints(outline, true);
    }
    this.glowGraphics.setVisible(true);
    this.glowGraphics.setAlpha(0.85);
  }

  /**
   * Mark a room as having completed a step there. The ✓ is rendered by
   * the room's DOM label (see isRoomCompleted); this manager only keeps
   * the state. A completion expires on its own after BADGE_TTL_MS (a
   * re-completion refreshes it), so the ambient showcase never fills up
   * with stale badges; clearCompletedBadges removes them immediately.
   */
  setRoomCompleted(roomId: string, completed: boolean): void {
    if (!completed) {
      this.badgeTimers.get(roomId)?.remove(false);
      this.badgeTimers.delete(roomId);
      this.completedRooms.delete(roomId);
      return;
    }
    this.completedRooms.add(roomId);
    this.scheduleBadgeExpiry(roomId);
  }

  /** Whether the room currently shows a ✓ on its DOM label. */
  isRoomCompleted(roomId: string): boolean {
    return this.completedRooms.has(roomId);
  }

  /** The room's block group color (for the DOM label's dot). */
  getGroupColor(roomId: string): number {
    return getOfficeRoom(roomId)?.groupColor ?? 0xffffff;
  }

  clearCompletedBadges(): void {
    for (const timer of this.badgeTimers.values()) timer.remove(false);
    this.badgeTimers.clear();
    this.completedRooms.clear();
  }

  private scheduleBadgeExpiry(roomId: string): void {
    this.badgeTimers.get(roomId)?.remove(false);
    this.badgeTimers.set(
      roomId,
      this.scene.time.delayedCall(BADGE_TTL_MS, () => {
        this.badgeTimers.delete(roomId);
        this.completedRooms.delete(roomId);
      }),
    );
  }

  private renderFloor(): void {
    const graphics = this.scene.add.graphics();
    graphics.setDepth(0);
    const hall = getGreatHallRect();
    const garden = getGardenRect();
    for (let col = 0; col < GRID_COLS; col += 1) {
      for (let row = 0; row < GRID_ROWS; row += 1) {
        const point = gridToIso(col, row);
        const inRoom = roomAt(col, row) !== null;
        const inHall =
          col >= hall.col &&
          col < hall.col + hall.w &&
          row >= hall.row &&
          row < hall.row + hall.h;
        const inGarden =
          col >= garden.col &&
          col < garden.col + garden.w &&
          row >= garden.row &&
          row < garden.row + garden.h;
        const parity = (col + row) % 2 === 0;
        // The hall is a room rect too, so its carpet must win over the
        // room floor — check inHall first.
        const color = inHall
          ? parity
            ? HALL_CARPET_A
            : HALL_CARPET_B
          : inGarden
            ? parity
              ? GARDEN_A
              : GARDEN_B
            : inRoom
              ? parity
                ? FLOOR_A
                : FLOOR_B
              : parity
                ? CORRIDOR_A
                : CORRIDOR_B;
        graphics.fillStyle(color, 1);
        graphics.fillPoints(diamond(point.x, point.y, TILE_W / 2, TILE_H / 2), true);
        if (!inRoom && !inHall) {
          // Christmas: snow dusting on the corridors and the garden lawn
          // (the rooms and the hall stay warm inside). A light veil over
          // every tile, plus a thicker patch on every third tile —
          // deterministic, so the pattern never shifts between renders.
          graphics.fillStyle(CHRISTMAS_SNOW, 0.16);
          graphics.fillPoints(diamond(point.x, point.y, TILE_W / 2, TILE_H / 2), true);
          if ((col + row * 2) % 3 === 0) {
            graphics.fillStyle(CHRISTMAS_SNOW, 0.35);
            graphics.fillPoints(diamond(point.x, point.y, 12, 6), true);
          }
        }
      }
    }
  }

  private renderRoom(rect: RoomRect): void {
    // The great hall is open and drawn whole by renderGreatHall — no
    // walls, no desks, no shelves, no plant.
    if (rect.id === GREAT_HALL_ROOM_ID) return;
    const room = getOfficeRoom(rect.id);
    const groupColor = room?.groupColor ?? 0x5d8f9a;
    const door = getDoorTile(rect.id);

    // Room floor tint + outline, one graphics per room.
    const floor = this.scene.add.graphics();
    floor.setDepth(1);
    for (let col = rect.col; col < rect.col + rect.w; col += 1) {
      for (let row = rect.row; row < rect.row + rect.h; row += 1) {
        const point = gridToIso(col, row);
        floor.fillStyle(groupColor, 0.16);
        floor.fillPoints(diamond(point.x, point.y, TILE_W / 2, TILE_H / 2), true);
      }
    }
    if (door) {
      const doorPoint = gridToIso(door.col, door.row);
      floor.fillStyle(DOOR_THRESHOLD, 0.75);
      floor.fillPoints(diamond(doorPoint.x, doorPoint.y, TILE_W / 2 - 6, TILE_H / 2 - 3), true);
    }
    floor.lineStyle(1.5, groupColor, 0.55);
    floor.strokePoints(roomOutline(rect), true);

    // The office appears at once — no entrance fade, no stagger.
    // Room 04's jade shimmer layers must exist before the shelves and the
    // display orb draw their cores into them.
    if (rect.id === "04") this.prepareJadeShimmer(rect);
    this.renderWalls(rect, door);
    this.renderFurniture(rect);
    this.renderShelves(rect, door);
    this.renderChairs(rect);
    this.renderPlant(rect);
    this.renderRoomDecor(rect);
  }

  /**
   * Walls on all four edges. The two south-facing edges get the full wall
   * height; the north-facing edges get half height so the interior stays
   * visible. The door tile is left open.
   *
   * Depth: a wall sorts by the y of its FLOOR edge (the top edge of the
   * quad), not the bottom of the face — the face extends toward the viewer
   * below its floor line, so sorting by the bottom edge would wrongly cover
   * workers walking in front of the wall. Front (south) walls are drawn one
   * graphics per segment so each sorts by its own floor edge; back walls are
   * half height and grouped per room (their overlap with walkers is ~0px).
   */
  private renderWalls(rect: RoomRect, door: GridTile | null): Phaser.GameObjects.Graphics[] {
    const north = gridToIso(rect.col, rect.row);
    const backWalls = this.scene.add.graphics();
    backWalls.setDepth(north.y);
    const segments: Phaser.GameObjects.Graphics[] = [backWalls];

    const isDoor = (col: number, row: number): boolean =>
      door !== null && door.col === col && door.row === row;
    const halfHeight = Math.round(WALL_HEIGHT / 2);

    // North-west edge (back-left): tiles (col0, row), top-left edge of each diamond.
    for (let row = rect.row; row < rect.row + rect.h; row += 1) {
      if (isDoor(rect.col, row)) continue;
      const point = gridToIso(rect.col, row);
      this.wallSegment(
        backWalls,
        point.x,
        point.y - TILE_H / 2,
        point.x - TILE_W / 2,
        point.y,
        halfHeight,
        WALL_BACK_SW,
      );
    }
    // North-east edge (back-right): tiles (col, row0), top-right edge of each diamond.
    for (let col = rect.col; col < rect.col + rect.w; col += 1) {
      if (isDoor(col, rect.row)) continue;
      const point = gridToIso(col, rect.row);
      this.wallSegment(
        backWalls,
        point.x,
        point.y - TILE_H / 2,
        point.x + TILE_W / 2,
        point.y,
        halfHeight,
        WALL_BACK_SE,
      );
    }
    // South-west edge (front-left): tiles (col, row0+h-1), bottom-left edge.
    const lastRow = rect.row + rect.h - 1;
    for (let col = rect.col; col < rect.col + rect.w; col += 1) {
      if (isDoor(col, lastRow)) continue;
      const point = gridToIso(col, lastRow);
      const segment = this.scene.add.graphics();
      segment.setDepth(point.y + TILE_H / 2);
      this.wallSegment(
        segment,
        point.x - TILE_W / 2,
        point.y,
        point.x,
        point.y + TILE_H / 2,
        WALL_HEIGHT,
        WALL_SW,
      );
      segments.push(segment);
    }
    // South-east edge (front-right): tiles (col0+w-1, row), bottom-right edge.
    const lastCol = rect.col + rect.w - 1;
    for (let row = rect.row; row < rect.row + rect.h; row += 1) {
      if (isDoor(lastCol, row)) continue;
      const point = gridToIso(lastCol, row);
      const segment = this.scene.add.graphics();
      segment.setDepth(point.y + TILE_H / 2);
      this.wallSegment(
        segment,
        point.x,
        point.y + TILE_H / 2,
        point.x + TILE_W / 2,
        point.y,
        WALL_HEIGHT,
        WALL_SE,
      );
      segments.push(segment);
    }
    return segments;
  }

  private wallSegment(
    graphics: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    height: number,
    color: number,
  ): void {
    graphics.fillStyle(color, 1);
    graphics.fillPoints(
      [
        { x: x1, y: y1 },
        { x: x2, y: y2 },
        { x: x2, y: y2 + height },
        { x: x1, y: y1 + height },
      ],
      true,
    );
    graphics.lineStyle(1, 0x0d1519, 0.5);
    graphics.strokePoints(
      [
        { x: x1, y: y1 },
        { x: x2, y: y2 },
        { x: x2, y: y2 + height },
        { x: x1, y: y1 + height },
      ],
      true,
    );
  }

  private renderFurniture(rect: RoomRect): Phaser.GameObjects.GameObject[] {
    const objects: Phaser.GameObjects.GameObject[] = [];
    for (const tile of getFurnitureTiles(rect.id)) {
      const point = gridToIso(tile.col, tile.row);
      if (tile.kind === "desk" && this.atlasHas(DESK_FRAME)) {
        // Antahonist desk sprite + monitor on top of it. The desk + chair
        // + monitor are one set — the staff sits AT the desk, not beside it.
        const desk = this.scene.add
          .image(point.x, point.y, OFFICE_ATLAS_KEY, DESK_FRAME)
          .setOrigin(0.5, 1)
          .setScale(DESK_SCALE);
        desk.setDepth(point.y);
        objects.push(desk);
        if (this.atlasHas(MONITOR_FRAME)) {
          const monitor = this.scene.add
            .image(point.x + MONITOR_DX, point.y - MONITOR_SURFACE_Y, OFFICE_ATLAS_KEY, MONITOR_FRAME)
            .setOrigin(0.5, 1)
            .setScale(MONITOR_SCALE);
          monitor.setDepth(point.y);
          objects.push(monitor);
        }
        continue;
      }
      const graphics = this.scene.add.graphics();
      graphics.setDepth(point.y);
      if (tile.kind === "desk") {
        // Procedural fallback (atlas unavailable): the old isoBox desk.
        this.isoBox(graphics, point.x, point.y, 22, 11, 10, DESK_TOP, DESK_LEFT, DESK_RIGHT);
        // A monitor on the desk, facing the staff member seated north of
        // it: from the front we see its dark back panel, with a small
        // gold power light.
        graphics.fillStyle(0x1d262e, 1);
        graphics.fillRect(point.x - 9, point.y - 26, 18, 15);
        graphics.fillStyle(0x2a3641, 1);
        graphics.fillRect(point.x - 9, point.y - 26, 18, 2);
        graphics.fillStyle(0x8a6a48, 1);
        graphics.fillRect(point.x - 1, point.y - 11, 2, 3);
        graphics.fillStyle(0xd9a441, 1);
        graphics.fillRect(point.x + 6, point.y - 13, 2, 2);
        // A sheet of paper on the west half of the desk top.
        graphics.fillStyle(0xe8e2d0, 0.9);
        graphics.fillPoints(diamond(point.x - 14, point.y - 10, 6, 3), true);
      } else {
        this.isoBox(graphics, point.x, point.y, 20, 10, 15, CABINET_TOP, CABINET_LEFT, CABINET_RIGHT);
        graphics.fillStyle(0xd9a441, 0.9);
        graphics.fillRect(point.x - 1, point.y - 9, 2, 2);
      }
      objects.push(graphics);
    }
    return objects;
  }

  /** True when the office atlas loaded and carries this frame. */
  private atlasHas(frame: string): boolean {
    if (!this.scene.textures.exists(OFFICE_ATLAS_KEY)) return false;
    return this.scene.textures.get(OFFICE_ATLAS_KEY).has(frame);
  }

  /**
   * Backrest chairs: one per staff member (back to the north wall, sitter
   * facing south into the room) and one visitor chair per work point (back
   * to the south, sitter facing north toward the staff). North backs use
   * the Antahonist office chair (front view, backrest behind the sitter);
   * south backs use the ThirdAngle chair seen from behind, so the
   * visitor chair's back hides the seated requester's torso while their
   * head stays visible above it. A north back sorts behind its sitter, a
   * south back in front.
   */
  private renderChairs(rect: RoomRect): Phaser.GameObjects.GameObject[] {
    return getChairTiles(rect.id).map((tile) => this.renderChair(tile));
  }

  private renderChair(tile: ChairTile): Phaser.GameObjects.GameObject {
    const point = gridToIso(tile.col, tile.row);
    const northBack = tile.back === "north";
    // The backrest edge sets the depth: a north back sits behind the
    // sitter, a south back in front of them.
    const depth = point.y + (northBack ? -16 : 16);
    const frame = northBack ? CHAIR_FRAME : CHAIR_BACK_FRAME;
    const scale = northBack ? CHAIR_SCALE : CHAIR_BACK_SCALE;
    if (this.atlasHas(frame)) {
      const chair = this.scene.add
        .image(point.x, point.y, OFFICE_ATLAS_KEY, frame)
        .setOrigin(0.5, 1)
        .setScale(scale);
      chair.setDepth(depth);
      return chair;
    }
    // Procedural fallback (atlas unavailable): the old panel backrest.
    const graphics = this.scene.add.graphics();
    graphics.setDepth(depth);
    // Seat diamond (mostly hidden under a sitter; visible on empty chairs).
    graphics.fillStyle(CHAIR_TOP, 1);
    graphics.fillPoints(diamond(point.x, point.y, 15, 7.5), true);
    graphics.lineStyle(1, CHAIR_DARK, 0.8);
    graphics.strokePoints(diamond(point.x, point.y, 15, 7.5), true);
    // Backrest panel. It must CLEARLY frame the sitter: the sprite is
    // 32px wide and 48px tall, so a 34-wide panel that ends below the
    // head was almost entirely hidden behind the sitter (the first
    // version was invisible in the real browser). The north back is 46
    // wide and rises 6px above the head; the south back is 44 wide and
    // covers the torso up to the shoulders, the head above it.
    const halfW = northBack ? 23 : 22;
    const top = northBack ? point.y - 54 : point.y - 30;
    const base = northBack ? point.y - 6 : point.y + 8;
    graphics.fillStyle(CHAIR_FRONT, 1);
    graphics.fillPoints(
      [
        { x: point.x - halfW, y: base },
        { x: point.x + halfW, y: base },
        { x: point.x + halfW, y: top },
        { x: point.x - halfW, y: top },
      ],
      true,
    );
    // Top rail + two slats.
    graphics.fillStyle(CHAIR_TOP, 1);
    graphics.fillRect(point.x - halfW, top, halfW * 2, 5);
    graphics.fillStyle(CHAIR_DARK, 1);
    graphics.fillRect(point.x - 9, top + 7, 2, base - top - 11);
    graphics.fillRect(point.x + 7, top + 7, 2, base - top - 11);
    // Short legs under the seat.
    graphics.fillRect(point.x - 13, point.y + 2, 3, 5);
    graphics.fillRect(point.x + 10, point.y + 2, 3, 5);
    return graphics;
  }

  /** Tall bookcases on the north wall (decorative; wall tiles are not walkable). */
  private renderShelves(rect: RoomRect, door: GridTile | null): Phaser.GameObjects.Graphics[] {
    // Room 04 is the motif vault: its shelves hold ngọc giản (jade slips),
    // not books — glowing orbs with light shimmering inside.
    if (rect.id === "04") return this.renderJadeSlipShelves(rect, door);
    const objects: Phaser.GameObjects.Graphics[] = [];
    const shelfCols = [rect.col + 2, rect.col + 5].filter(
      (col) => !(door && door.col === col && door.row === rect.row),
    );
    shelfCols.forEach((col, index) => {
      const point = gridToIso(col, rect.row);
      const graphics = this.scene.add.graphics();
      graphics.setDepth(point.y);
      this.isoBox(graphics, point.x, point.y, 24, 12, 22, SHELF_TOP, SHELF_LEFT, SHELF_RIGHT);
      // Book spines on the south-east face.
      for (let i = 0; i < 3; i += 1) {
        graphics.fillStyle(BOOK_COLORS[(index + i) % BOOK_COLORS.length], 1);
        graphics.fillPoints(
          [
            { x: point.x + 2 + i * 6, y: point.y - 18 + i * 3 },
            { x: point.x + 6 + i * 6, y: point.y - 16 + i * 3 },
            { x: point.x + 6 + i * 6, y: point.y - 8 + i * 3 },
            { x: point.x + 2 + i * 6, y: point.y - 10 + i * 3 },
          ],
          true,
        );
      }
      objects.push(graphics);
    });
    return objects;
  }

  /** A potted plant in the west corner (a wall tile, so no worker can clip it). */
  private renderPlant(rect: RoomRect): Phaser.GameObjects.Graphics {
    const point = gridToIso(rect.col, rect.row + rect.h - 1);
    const graphics = this.scene.add.graphics();
    graphics.setDepth(point.y);
    this.isoBox(graphics, point.x, point.y, 10, 5, 6, POT_COLOR, 0x7c4a33, 0x65402c);
    graphics.fillStyle(FOLIAGE_A, 1);
    graphics.fillCircle(point.x, point.y - 14, 8);
    graphics.fillStyle(FOLIAGE_B, 1);
    graphics.fillCircle(point.x - 5, point.y - 10, 6);
    graphics.fillCircle(point.x + 5, point.y - 10, 6);
    graphics.fillStyle(0x7ba06b, 1);
    graphics.fillCircle(point.x, point.y - 17, 4);
    return graphics;
  }

  /**
   * The jade-slip shimmer layers for room 04: one graphics object per
   * orb location (two shelves + the display orb), each sorting at its
   * own depth so a worker walking in front still covers the cores. One
   * tween breathes all three together — the only looping animation in
   * the office, and only because Tran asked for the shimmer itself.
   */
  private prepareJadeShimmer(rect: RoomRect): void {
    const places = [
      { key: "shelf-0", point: gridToIso(rect.col + 2, rect.row) },
      { key: "shelf-1", point: gridToIso(rect.col + 5, rect.row) },
      { key: "display", point: gridToIso(rect.col + 3, rect.row + 2) },
    ];
    const targets: Phaser.GameObjects.Graphics[] = [];
    for (const place of places) {
      const graphics = this.scene.add.graphics();
      graphics.setDepth(place.point.y + 1);
      graphics.setAlpha(0.85);
      this.jadeShimmerByKey.set(place.key, graphics);
      targets.push(graphics);
    }
    if (!this.reducedMotion) {
      this.scene.tweens.add({
        targets,
        alpha: 0.55,
        duration: 2200,
        yoyo: true,
        repeat: -1,
        ease: "Sine.easeInOut",
      });
    }
  }

  /**
   * Room 04's shelves hold ngọc giản: round orbs with light shimmering
   * inside (the cores draw into the shimmer layers), plus one small
   * glowing book on the second shelf's side face. Same shelf positions
   * and box shape as the bookcases, so the wall layout never changes.
   */
  private renderJadeSlipShelves(rect: RoomRect, door: GridTile | null): Phaser.GameObjects.Graphics[] {
    const objects: Phaser.GameObjects.Graphics[] = [];
    const shelfCols = [rect.col + 2, rect.col + 5].filter(
      (col) => !(door && door.col === col && door.row === rect.row),
    );
    shelfCols.forEach((col, index) => {
      const point = gridToIso(col, rect.row);
      const graphics = this.scene.add.graphics();
      graphics.setDepth(point.y);
      this.isoBox(graphics, point.x, point.y, 24, 12, 22, SHELF_TOP, SHELF_LEFT, SHELF_RIGHT);
      // Gold trim along the top edge.
      graphics.lineStyle(1.5, GATE_GOLD, 0.8);
      graphics.lineBetween(point.x - 24, point.y - 22, point.x, point.y - 10);
      graphics.lineBetween(point.x, point.y - 10, point.x + 24, point.y - 22);
      // Jade orbs on the south-east face: 3 rows x 3, following the
      // face's slope (the face rises 1px for every 2px east).
      const shimmer = this.jadeShimmerByKey.get(`shelf-${index}`);
      for (let c = 0; c < 3; c += 1) {
        const orbX = point.x + 5 + c * 7;
        const topY = point.y - 10 - (orbX - point.x) * 0.5;
        for (let r = 0; r < 3; r += 1) {
          const orbY = topY + (0.25 + r * 0.25) * 22;
          graphics.fillStyle(JADE_HALO, 0.25);
          graphics.fillCircle(orbX, orbY, 5);
          graphics.fillStyle(JADE_BODY, 1);
          graphics.fillCircle(orbX, orbY, 3);
          shimmer?.fillStyle(JADE_CORE, 1);
          shimmer?.fillCircle(orbX, orbY, 1.5);
        }
      }
      // One small glowing book on the south-west face of the second shelf.
      if (index === 1) {
        graphics.fillStyle(GATE_GOLD, 0.35);
        graphics.fillPoints(
          [
            { x: point.x - 19, y: point.y - 5 },
            { x: point.x - 7, y: point.y - 11 },
            { x: point.x - 7, y: point.y - 1 },
            { x: point.x - 19, y: point.y + 5 },
          ],
          true,
        );
        graphics.fillStyle(PAPER_CREAM, 1);
        graphics.fillPoints(
          [
            { x: point.x - 17, y: point.y - 6 },
            { x: point.x - 9, y: point.y - 10 },
            { x: point.x - 9, y: point.y - 2 },
            { x: point.x - 17, y: point.y + 2 },
          ],
          true,
        );
      }
      objects.push(graphics);
    });
    return objects;
  }

  /**
   * Xianxia decor: the incense burner plus the room's signature piece,
   * drawn from the layout's decor tiles (which are blocked, so walkers
   * route around the objects). Room 02's formation circle is floor paint
   * and is drawn separately.
   */
  private renderRoomDecor(rect: RoomRect): void {
    for (const tile of getDecorTiles(rect.id)) {
      const point = gridToIso(tile.col, tile.row);
      switch (tile.kind) {
        case "incense-burner":
          this.renderIncenseBurner(point);
          break;
        case "guidance-counter":
          this.renderGuidanceCounter(point);
          break;
        case "canteen-table":
          this.renderCanteenTable(point);
          break;
        case "command-banner":
          this.renderCommandBanner(point);
          break;
        case "reading-stand":
          this.renderReadingStand(point);
          break;
        case "jade-orb-display":
          this.renderJadeOrbDisplay(point);
          break;
        case "pill-furnace":
          this.renderPillFurnace(point);
          break;
        case "sand-table":
          this.renderSandTable(point);
          break;
        case "scene-mirror":
          this.renderSceneMirror(point);
          break;
        case "brush-rack":
          this.renderBrushRack(point);
          break;
        case "whetstone":
          this.renderWhetstone(point);
          break;
        case "jade-bench":
          this.renderJadeBench(point);
          break;
        case "scroll-altar":
          this.renderScrollAltar(point);
          break;
      }
    }
    if (rect.id === "02") this.renderFormationCircle(rect);
  }

  /** A bronze incense burner: pot, three sticks, two wisps of smoke. */
  private renderIncenseBurner(point: IsoPoint): void {
    const graphics = this.scene.add.graphics();
    graphics.setDepth(point.y);
    this.isoBox(graphics, point.x, point.y, 10, 5, 6, BRONZE, 0x6e5228, 0x57401e);
    graphics.lineStyle(1, 0x8a4a2a, 1);
    graphics.lineBetween(point.x - 3, point.y - 8, point.x - 3, point.y - 16);
    graphics.lineBetween(point.x, point.y - 9, point.x, point.y - 18);
    graphics.lineBetween(point.x + 3, point.y - 8, point.x + 3, point.y - 16);
    graphics.fillStyle(0xf5a542, 1);
    graphics.fillCircle(point.x - 3, point.y - 17, 1);
    graphics.fillCircle(point.x, point.y - 19, 1);
    graphics.fillCircle(point.x + 3, point.y - 17, 1);
    graphics.fillStyle(0xbfc8cc, 0.4);
    graphics.fillCircle(point.x, point.y - 23, 2);
    graphics.fillCircle(point.x + 2, point.y - 27, 1.5);
  }

  /**
   * The great hall's guidance counter: a long wooden counter with a gold
   * trim and a small signboard, where the receptionist receives each
   * requester. The visitor stands south of it, the receptionist north.
   */
  private renderGuidanceCounter(point: IsoPoint): void {
    const graphics = this.scene.add.graphics();
    graphics.setDepth(point.y);
    this.isoBox(graphics, point.x, point.y, 24, 12, 14, DESK_TOP, DESK_LEFT, DESK_RIGHT);
    // Gold trim along the counter's top edge, and a small hanging sign.
    graphics.lineStyle(1.5, GATE_GOLD, 0.9);
    graphics.lineBetween(point.x - 12, point.y - 14, point.x + 12, point.y - 14);
    graphics.fillStyle(0x7a5a3a, 1);
    graphics.fillRect(point.x - 7, point.y - 30, 14, 10);
    graphics.lineStyle(1, GATE_GOLD, 0.9);
    graphics.strokeRect(point.x - 7, point.y - 30, 14, 10);
    // A scroll and a brush resting on the counter.
    graphics.fillStyle(PAPER_CREAM, 1);
    graphics.fillRect(point.x - 10, point.y - 17, 12, 3);
    graphics.lineStyle(1.5, 0x3a2a18, 1);
    graphics.lineBetween(point.x + 3, point.y - 18, point.x + 9, point.y - 15);
  }

  /**
   * The great hall's canteen tables: a round wooden tea table with a jade
   * teapot and two cups, where staff sit drinking tea and coffee. The
   * sitters are the hall's canteen staff, one on each side of the table.
   */
  private renderCanteenTable(point: IsoPoint): void {
    const graphics = this.scene.add.graphics();
    graphics.setDepth(point.y);
    // Pedestal + round top with a gold rim.
    graphics.fillStyle(DARK_WOOD, 1);
    graphics.fillRect(point.x - 2, point.y - 10, 4, 10);
    graphics.fillStyle(DESK_TOP, 1);
    graphics.fillEllipse(point.x, point.y - 10, 30, 15);
    graphics.lineStyle(1.5, GATE_GOLD, 0.8);
    graphics.strokeEllipse(point.x, point.y - 10, 30, 15);
    // Jade teapot in the middle, two white cups beside it.
    graphics.fillStyle(JADE_BODY, 1);
    graphics.fillEllipse(point.x, point.y - 16, 8, 6);
    graphics.fillRect(point.x - 1, point.y - 19, 2, 3);
    graphics.lineStyle(1.5, JADE_BODY, 1);
    graphics.lineBetween(point.x + 4, point.y - 16, point.x + 7, point.y - 18);
    graphics.fillStyle(PAPER_CREAM, 1);
    graphics.fillEllipse(point.x - 9, point.y - 13, 4, 3);
    graphics.fillEllipse(point.x + 9, point.y - 13, 4, 3);
  }

  /** Room 02 (coordination): a command banner on a pole. */
  private renderCommandBanner(point: IsoPoint): void {
    const graphics = this.scene.add.graphics();
    graphics.setDepth(point.y);
    graphics.fillStyle(DARK_WOOD, 1);
    graphics.fillRect(point.x - 1, point.y - 40, 2, 40);
    graphics.fillStyle(GATE_GOLD, 1);
    graphics.fillPoints(diamond(point.x, point.y - 42, 3, 3), true);
    graphics.fillStyle(BANNER_RED, 1);
    graphics.fillRect(point.x + 2, point.y - 38, 14, 24);
    graphics.lineStyle(1, GATE_GOLD, 0.9);
    graphics.strokeRect(point.x + 2, point.y - 38, 14, 24);
    graphics.fillStyle(GATE_GOLD, 1);
    graphics.fillCircle(point.x + 9, point.y - 26, 3);
    graphics.lineStyle(1, GATE_GOLD, 1);
    graphics.lineBetween(point.x + 9, point.y - 14, point.x + 9, point.y - 10);
  }

  /** Room 02 (coordination): a formation circle painted on the floor. */
  private renderFormationCircle(rect: RoomRect): void {
    const tile = gridToIso(rect.col + 3, rect.row + 2);
    const cx = tile.x + TILE_W / 4;
    const cy = tile.y + TILE_H / 4;
    const graphics = this.scene.add.graphics();
    graphics.setDepth(1);
    graphics.lineStyle(1.5, GATE_GOLD, 0.5);
    graphics.strokeCircle(cx, cy, 44);
    graphics.lineStyle(1, GATE_GOLD, 0.35);
    graphics.strokeCircle(cx, cy, 30);
    for (let i = 0; i < 8; i += 1) {
      const angle = (i * Math.PI) / 4;
      graphics.lineStyle(1, GATE_GOLD, 0.5);
      graphics.lineBetween(
        cx + Math.cos(angle) * 40,
        cy + Math.sin(angle) * 40,
        cx + Math.cos(angle) * 48,
        cy + Math.sin(angle) * 48,
      );
    }
    graphics.fillStyle(GATE_GOLD, 0.7);
    graphics.fillPoints(diamond(cx, cy, 4, 4), true);
  }

  /** Room 03 (library): a reading stand with a large open book. */
  private renderReadingStand(point: IsoPoint): void {
    const graphics = this.scene.add.graphics();
    graphics.setDepth(point.y);
    this.isoBox(graphics, point.x, point.y, 16, 8, 8, SHELF_TOP, SHELF_LEFT, SHELF_RIGHT);
    graphics.fillStyle(PAPER_CREAM, 1);
    graphics.fillPoints(diamond(point.x, point.y - 8, 13, 6), true);
    graphics.lineStyle(1, 0x8a7a5a, 1);
    graphics.lineBetween(point.x, point.y - 14, point.x, point.y - 2);
    graphics.lineStyle(1, 0x9a9a9a, 0.8);
    graphics.lineBetween(point.x - 10, point.y - 9, point.x - 3, point.y - 12);
    graphics.lineBetween(point.x - 10, point.y - 6, point.x - 3, point.y - 9);
    graphics.lineBetween(point.x + 3, point.y - 12, point.x + 10, point.y - 9);
    graphics.lineBetween(point.x + 3, point.y - 9, point.x + 10, point.y - 6);
  }

  /** Room 04 (motif vault): one large jade orb on a pedestal, shimmering. */
  private renderJadeOrbDisplay(point: IsoPoint): void {
    const graphics = this.scene.add.graphics();
    graphics.setDepth(point.y);
    this.isoBox(graphics, point.x, point.y, 10, 5, 10, DARK_WOOD, 0x38261a, 0x2a1c12);
    graphics.fillStyle(JADE_HALO, 0.25);
    graphics.fillCircle(point.x, point.y - 20, 11);
    graphics.fillStyle(JADE_BODY, 1);
    graphics.fillCircle(point.x, point.y - 20, 7);
    const shimmer = this.jadeShimmerByKey.get("display");
    shimmer?.fillStyle(JADE_CORE, 1);
    shimmer?.fillCircle(point.x, point.y - 20, 3);
  }

  /** Room 05 (research): a bronze pill furnace with a warm glow. */
  private renderPillFurnace(point: IsoPoint): void {
    const graphics = this.scene.add.graphics();
    graphics.setDepth(point.y);
    graphics.fillStyle(0xd97a2a, 0.3);
    graphics.fillEllipse(point.x, point.y + 1, 32, 14);
    graphics.fillStyle(0x57401e, 1);
    graphics.fillRect(point.x - 9, point.y - 6, 3, 6);
    graphics.fillRect(point.x + 6, point.y - 6, 3, 6);
    graphics.fillStyle(0xf5a542, 0.8);
    graphics.fillCircle(point.x, point.y - 4, 3);
    graphics.fillStyle(BRONZE, 1);
    graphics.fillEllipse(point.x, point.y - 12, 26, 18);
    graphics.fillStyle(BRONZE_LIGHT, 1);
    graphics.fillEllipse(point.x, point.y - 17, 26, 10);
    graphics.fillStyle(BRONZE, 1);
    graphics.fillEllipse(point.x, point.y - 21, 16, 8);
    graphics.fillStyle(BRONZE_LIGHT, 1);
    graphics.fillCircle(point.x, point.y - 25, 2);
  }

  /** Room 06 (outline): a sand table with a miniature mountain-river model. */
  private renderSandTable(point: IsoPoint): void {
    const graphics = this.scene.add.graphics();
    graphics.setDepth(point.y);
    this.isoBox(graphics, point.x, point.y, 20, 10, 8, SHELF_TOP, SHELF_LEFT, SHELF_RIGHT);
    graphics.fillStyle(0x5d7a6a, 1);
    graphics.fillTriangle(point.x - 12, point.y - 8, point.x - 8, point.y - 15, point.x - 4, point.y - 8);
    graphics.fillTriangle(point.x - 2, point.y - 10, point.x + 2, point.y - 17, point.x + 6, point.y - 10);
    graphics.fillTriangle(point.x + 5, point.y - 7, point.x + 9, point.y - 13, point.x + 13, point.y - 7);
    graphics.lineStyle(2, 0x5d8f9a, 1);
    graphics.lineBetween(point.x - 14, point.y - 6, point.x - 4, point.y - 9);
    graphics.lineBetween(point.x - 4, point.y - 9, point.x + 6, point.y - 7);
    graphics.lineBetween(point.x + 6, point.y - 7, point.x + 14, point.y - 10);
    graphics.fillStyle(0x648b5f, 1);
    graphics.fillCircle(point.x - 4, point.y - 5, 1.5);
    graphics.fillCircle(point.x + 10, point.y - 6, 1.5);
  }

  /** Room 07 (scene breakdown): a standing mirror showing a tiny scene. */
  private renderSceneMirror(point: IsoPoint): void {
    const graphics = this.scene.add.graphics();
    graphics.setDepth(point.y);
    graphics.fillStyle(DARK_WOOD, 1);
    graphics.fillRect(point.x - 10, point.y - 3, 20, 3);
    graphics.fillRect(point.x - 2, point.y - 8, 4, 6);
    graphics.fillStyle(MIRROR_GLASS, 1);
    graphics.fillEllipse(point.x, point.y - 24, 18, 32);
    graphics.lineStyle(2, GATE_GOLD, 1);
    graphics.strokeEllipse(point.x, point.y - 24, 18, 32);
    graphics.fillStyle(0x5d7a6a, 1);
    graphics.fillTriangle(point.x - 6, point.y - 16, point.x - 2, point.y - 24, point.x + 2, point.y - 16);
    graphics.fillStyle(GATE_GOLD, 1);
    graphics.fillCircle(point.x + 4, point.y - 32, 1.5);
    graphics.lineStyle(1, 0x5d8f9a, 1);
    graphics.lineBetween(point.x - 5, point.y - 13, point.x + 5, point.y - 13);
  }

  /** Room 08 (writing studio): a brush rack with three brushes. */
  private renderBrushRack(point: IsoPoint): void {
    const graphics = this.scene.add.graphics();
    graphics.setDepth(point.y);
    graphics.fillStyle(DARK_WOOD, 1);
    graphics.fillRect(point.x - 10, point.y - 20, 2, 20);
    graphics.fillRect(point.x + 8, point.y - 20, 2, 20);
    graphics.fillRect(point.x - 11, point.y - 22, 22, 2);
    const brushes = [
      { x: point.x - 6, tipY: point.y - 10 },
      { x: point.x, tipY: point.y - 8 },
      { x: point.x + 6, tipY: point.y - 12 },
    ];
    for (const brush of brushes) {
      graphics.lineStyle(1, 0x8a6a3a, 1);
      graphics.lineBetween(brush.x, point.y - 20, brush.x, brush.tipY);
      graphics.fillStyle(0x2a2a2a, 1);
      graphics.fillCircle(brush.x, brush.tipY + 1, 2);
    }
  }

  /** Room 09 (critique): a whetstone with a sword laid across it. */
  private renderWhetstone(point: IsoPoint): void {
    const graphics = this.scene.add.graphics();
    graphics.setDepth(point.y);
    this.isoBox(graphics, point.x, point.y, 18, 9, 6, STONE_GRAY, 0x4e5f68, 0x3d4b53);
    graphics.fillStyle(0xd9e2e8, 1);
    graphics.fillPoints(
      [
        { x: point.x - 14, y: point.y - 10 },
        { x: point.x + 10, y: point.y - 14 },
        { x: point.x + 12, y: point.y - 12 },
        { x: point.x - 12, y: point.y - 8 },
      ],
      true,
    );
    graphics.fillStyle(0x6b4a2a, 1);
    graphics.fillRect(point.x - 18, point.y - 11, 5, 3);
    graphics.lineStyle(1, GATE_GOLD, 1);
    graphics.lineBetween(point.x - 13, point.y - 12, point.x - 13, point.y - 7);
  }

  /** Room 10 (editing): a workbench with a jade block and a carving knife. */
  private renderJadeBench(point: IsoPoint): void {
    const graphics = this.scene.add.graphics();
    graphics.setDepth(point.y);
    this.isoBox(graphics, point.x, point.y, 18, 9, 8, SHELF_TOP, SHELF_LEFT, SHELF_RIGHT);
    this.isoBox(graphics, point.x - 3, point.y - 8, 8, 4, 5, JADE_BODY, 0x4a8a72, 0x3a6a58);
    graphics.lineStyle(1, 0xd9e2e8, 1);
    graphics.lineBetween(point.x + 6, point.y - 12, point.x + 12, point.y - 10);
    graphics.fillStyle(0x6b4a2a, 1);
    graphics.fillRect(point.x + 12, point.y - 11, 4, 2);
  }

  /** Room 12 (continuity & handover): a sealed scroll on an altar table. */
  private renderScrollAltar(point: IsoPoint): void {
    const graphics = this.scene.add.graphics();
    graphics.setDepth(point.y);
    this.isoBox(graphics, point.x, point.y, 16, 8, 10, DARK_WOOD, 0x38261a, 0x2a1c12);
    graphics.fillStyle(PAPER_CREAM, 1);
    graphics.fillRect(point.x - 10, point.y - 16, 20, 4);
    graphics.fillStyle(0xd9d2b8, 1);
    graphics.fillCircle(point.x - 10, point.y - 14, 2.5);
    graphics.fillCircle(point.x + 10, point.y - 14, 2.5);
    graphics.fillStyle(CHRISTMAS_RED, 1);
    graphics.fillRect(point.x - 2, point.y - 16, 4, 4);
    graphics.lineStyle(1, CHRISTMAS_RED, 1);
    graphics.lineBetween(point.x + 4, point.y - 16, point.x + 4, point.y - 12);
  }

  /** An isometric box: diamond top plus two shaded side faces. */
  private isoBox(
    graphics: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    halfW: number,
    halfH: number,
    height: number,
    topColor: number,
    leftColor: number,
    rightColor: number,
  ): void {
    const topY = cy - height;
    // Left (south-west) face.
    graphics.fillStyle(leftColor, 1);
    graphics.fillPoints(
      [
        { x: cx - halfW, y: topY },
        { x: cx, y: topY + halfH },
        { x: cx, y: cy + halfH },
        { x: cx - halfW, y: cy },
      ],
      true,
    );
    // Right (south-east) face.
    graphics.fillStyle(rightColor, 1);
    graphics.fillPoints(
      [
        { x: cx, y: topY + halfH },
        { x: cx + halfW, y: topY },
        { x: cx + halfW, y: cy },
        { x: cx, y: cy + halfH },
      ],
      true,
    );
    // Top face.
    graphics.fillStyle(topColor, 1);
    graphics.fillPoints(diamond(cx, topY, halfW, halfH), true);
    graphics.lineStyle(1, 0x0d1519, 0.45);
    graphics.strokePoints(diamond(cx, topY, halfW, halfH), true);
  }
}
