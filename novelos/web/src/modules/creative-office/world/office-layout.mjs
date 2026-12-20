/**
 * Isometric office layout (spec §2, §2.1).
 *
 * Pure data + geometry: no Phaser, no DOM, so the grid, the walkability rules
 * and the coordinate conversion are unit-testable with node --test. The Phaser
 * scene renders this layout; it never invents its own geometry.
 *
 * Grid: 38 columns x 22 rows. Ten rooms (8x5 tiles each, all the same
 * size) plus the great hall fill the office. The rooms sit in a 4x3
 * arrangement with 2-tile corridors between them, pushed out to the
 * outer edge of the foundation on every side — no outer margin, the
 * rooms' outer walls are flush with the foundation's edge, in line with
 * the main gate on the south edge. The great hall is the only bigger
 * space — the open area between rooms 10 and 12, taking the corridors
 * around it (12x9), down to the gate. The northwest plot (the old
 * guidance room) is a small garden. Room perimeters are walls except
 * for one door tile per room; furniture tiles are blocked; work points
 * are the walkable tiles where a worker stands to work. The hall has no
 * walls of its own: its guidance counter, Christmas tree and canteen
 * tables are the only blocked tiles, and the two rooms' side walls are
 * its walls where they run alongside it (the north half).
 *
 *   rows 0-4    garden, rooms 02 03 04    (doors face south)
 *   rows 5-6    horizontal corridor
 *   rows 7-11   rooms 05 06 07 08         (doors face north)
 *   row 12      horizontal corridor (single tile)
 *   rows 13-17  rooms 09 10, hall, 12     (doors face north; hall is open)
 *   rows 18-21  hall (cols 18-29) + south floor — the hall runs down
 *               to the gate; the rooms stay 5 deep
 *   cols 8-9, 18-19, 28-29 are vertical corridors (cols 18-19 and 28-29
 *   only north of row 13 — south of it they belong to the hall).
 *
 * The main gate sits in the middle of the south edge (row 21), inside
 * the great hall's south edge. Every request enters through the gate and
 * starts its work in the hall, at the guidance counter; the hall's south
 * half is a canteen where staff sit drinking tea and coffee.
 */
import { getOfficeRoom } from "../domain/office-rooms.mjs";

export const TILE_W = 64;
export const TILE_H = 32;
export const GRID_COLS = 38;
export const GRID_ROWS = 22;
export const WALL_HEIGHT = 18;

export const ORIGIN_X = (GRID_ROWS - 1) * (TILE_W / 2) + TILE_W / 2;
export const ORIGIN_Y = 40;
export const WORLD_W = (GRID_COLS + GRID_ROWS) * (TILE_W / 2) + TILE_W;
export const WORLD_H = (GRID_COLS + GRID_ROWS) * (TILE_H / 2) + TILE_H + WALL_HEIGHT + 40;

const ROOM_COLS = [0, 10, 20, 30];
/**
 * Room rows: the bottom row sits one row higher than the even grid
 * (13, not 14) so the south strip is four tiles deep — the entrance
 * walk from the gate to the great hall. The middle-bottom corridor
 * is a single tile (row 12); the walkers still pass, single file.
 */
const ROOM_ROWS = [0, 7, 13];
const ROOM_W = 8;
const ROOM_H = 5;
const TOP_ROW = ROOM_ROWS[0];

/** The great hall's room id — it is a room plot, but open, not walled. */
export const GREAT_HALL_ROOM_ID = "hall";

/**
 * The great hall: not a room plot of its own, but the open space between
 * rooms 10 and 12, taking the corridors around it — from room 10's east
 * wall to room 12's west wall, and south all the way to the gate. It is
 * the only space bigger than a room (12x9 vs 8x5). The two rooms' side
 * walls are the hall's walls where they run alongside it (the north
 * half); the south half opens to the corridors on both sides. The
 * guidance counter stands in its north half, and the Christmas tree
 * stands beside the counter; the south half is a canteen with two tea
 * tables. The hall floor is carpeted, not snowed — it is the warm room
 * the snowy corridors lead into. The main gate opens into the hall's
 * south edge.
 */
const GREAT_HALL_RECT = Object.freeze({ col: 18, row: 13, w: 12, h: 9 });
/** The Christmas tree stands in the great hall, west of the counter. */
const HALL_TREE_TILE = Object.freeze({ col: 22, row: 14 });
/** The canteen tables in the hall's south half (absolute tiles). */
const HALL_CANTEEN_TABLES = Object.freeze([
  Object.freeze({ col: 22, row: 19 }),
  Object.freeze({ col: 25, row: 19 }),
]);

export function getGreatHallRect() {
  return { ...GREAT_HALL_RECT };
}

export function getGreatHallTreeTile() {
  return { ...HALL_TREE_TILE };
}

/**
 * The garden: the northwest plot (the old guidance room), kept as a small
 * open garden so the corner is not an empty hole. Three trees and one
 * stone bench; the rest of the plot is walkable lawn.
 */
const GARDEN_RECT = Object.freeze({ col: 0, row: 0, w: 8, h: 5 });
const GARDEN_TREES = Object.freeze([
  Object.freeze({ col: 1, row: 2 }),
  Object.freeze({ col: 4, row: 1 }),
  Object.freeze({ col: 5, row: 3 }),
]);
const GARDEN_BENCH = Object.freeze({ col: 2, row: 3 });

export function getGardenRect() {
  return { ...GARDEN_RECT };
}

export function getGardenTrees() {
  return GARDEN_TREES.map((tile) => ({ ...tile }));
}

export function getGardenBench() {
  return { ...GARDEN_BENCH };
}

/**
 * The room plots, listed explicitly: ten walled rooms plus the open great
 * hall. The northwest plot is the garden, not a room. Room numbers are
 * stable identifiers, not a sequence — 01 (guidance) and 11 (evaluation)
 * are gone, and the hall takes 11's plot without taking its number.
 */
const ROOM_RECTS = Object.freeze([
  Object.freeze({ id: "02", col: 10, row: 0, w: ROOM_W, h: ROOM_H }),
  Object.freeze({ id: "03", col: 20, row: 0, w: ROOM_W, h: ROOM_H }),
  Object.freeze({ id: "04", col: 30, row: 0, w: ROOM_W, h: ROOM_H }),
  Object.freeze({ id: "05", col: 0, row: 7, w: ROOM_W, h: ROOM_H }),
  Object.freeze({ id: "06", col: 10, row: 7, w: ROOM_W, h: ROOM_H }),
  Object.freeze({ id: "07", col: 20, row: 7, w: ROOM_W, h: ROOM_H }),
  Object.freeze({ id: "08", col: 30, row: 7, w: ROOM_W, h: ROOM_H }),
  Object.freeze({ id: "09", col: 0, row: 13, w: ROOM_W, h: ROOM_H }),
  // Every room is the same size (8x5); only the hall is bigger.
  Object.freeze({ id: "10", col: 10, row: 13, w: ROOM_W, h: ROOM_H }),
  Object.freeze({ id: GREAT_HALL_ROOM_ID, col: 18, row: 13, w: 12, h: 9 }),
  Object.freeze({ id: "12", col: 30, row: 13, w: ROOM_W, h: ROOM_H }),
]);

const RECT_BY_ID = new Map(ROOM_RECTS.map((rect) => [rect.id, rect]));

export function getRoomRect(roomId) {
  return RECT_BY_ID.get(roomId);
}

export function getAllRoomRects() {
  return ROOM_RECTS;
}

/**
 * The single door tile of a room (walkable; the rest of the perimeter is
 * wall). The great hall is open, so it has no door — null.
 */
export function getDoorTile(roomId) {
  const rect = RECT_BY_ID.get(roomId);
  if (!rect) return null;
  if (roomId === GREAT_HALL_ROOM_ID) return null;
  const doorCol = rect.col + 4;
  // Top row opens south; middle and bottom rows open north.
  const doorRow = rect.row === TOP_ROW ? rect.row + ROOM_H - 1 : rect.row;
  return { col: doorCol, row: doorRow };
}

/** Furniture tiles inside a room (blocked): two desks and one cabinet. The hall has none — its counter is decor, its tree is the hall tree. */
export function getFurnitureTiles(roomId) {
  const rect = RECT_BY_ID.get(roomId);
  if (!rect) return [];
  if (roomId === GREAT_HALL_ROOM_ID) return [];
  // Nothing may sit on the door axis (col+4): the tile behind a north door is
  // (col+4, row+1) and behind a south door is (col+4, row+3) — both must stay
  // walkable or the room becomes unreachable.
  // Each desk sits directly in front (south) of one staff member — chair
  // and desk are one set: the staff sits AT the desk, facing its monitor,
  // not beside it. The desks stand between the work points (row+2), so
  // every work point stays reachable from the north or the south row.
  return [
    { col: rect.col + 2, row: rect.row + 2, kind: "desk" },
    { col: rect.col + 5, row: rect.row + 2, kind: "desk" },
    { col: rect.col + 2, row: rect.row + 3, kind: "cabinet" },
  ];
}

/** Work-point tiles where a worker stands (walkable). Count follows room capacity. The hall's work points stand before the guidance counter (24,15) and on the open floor beside it (26,15). */
export function getWorkPoints(roomId) {
  const rect = RECT_BY_ID.get(roomId);
  if (!rect) return [];
  if (roomId === GREAT_HALL_ROOM_ID) {
    // Absolute: in front of the guidance counter (24,14) and one tile
    // east of it. The hall is not a room plot, so nothing here is
    // relative to its rect.
    return [
      { col: 24, row: 15 },
      { col: 26, row: 15 },
    ];
  }
  const room = getOfficeRoom(roomId);
  const count = room?.workPoints ?? 2;
  const points = [
    { col: rect.col + 1, row: rect.row + 2 },
    { col: rect.col + 4, row: rect.row + 2 },
    { col: rect.col + 6, row: rect.row + 2 },
  ];
  return points.slice(0, count);
}

/** Staff tiles: two per room, behind the desks (row+1), one tile in from each desk. The hall has one receptionist, behind the guidance counter, plus four canteen staff sitting at the two tea tables (one on each side of each table). */
export function getStaffTiles(roomId) {
  const rect = RECT_BY_ID.get(roomId);
  if (!rect) return [];
  if (roomId === GREAT_HALL_ROOM_ID) {
    // Absolute: the receptionist behind the guidance counter (24,14),
    // plus four canteen staff, one on each side of each tea table.
    return [
      { col: 24, row: 13 },
      { col: 22, row: 18 },
      { col: 22, row: 20 },
      { col: 25, row: 18 },
      { col: 25, row: 20 },
    ];
  }
  return [
    { col: rect.col + 2, row: rect.row + 1 },
    { col: rect.col + 5, row: rect.row + 1 },
  ];
}

/**
 * Chair tiles: one backrest chair per staff member (back to the north wall,
 * sitter facing south into the room) and one visitor chair per work point
 * (back to the south, sitter facing north toward the staff). Chairs are
 * visual only — their tiles stay walkable, so pathfinding never changes.
 * In the hall, the canteen staff sitting south of a tea table face north
 * toward it, so their chair backs face south; everyone else faces south.
 */
export function getChairTiles(roomId) {
  const rect = RECT_BY_ID.get(roomId);
  if (!rect) return [];
  if (roomId === GREAT_HALL_ROOM_ID) {
    const staff = getStaffTiles(roomId).map((tile) => ({
      ...tile,
      // The tea tables sit on row 19: staff south of them (row 20) face
      // north toward the table; the receptionist and the north-side
      // staff face south.
      back: tile.row > 19 ? "south" : "north",
    }));
    const visitors = getWorkPoints(roomId).map((tile) => ({ ...tile, back: "south" }));
    return [...staff, ...visitors];
  }
  const staff = getStaffTiles(roomId).map((tile) => ({ ...tile, back: "north" }));
  const visitors = getWorkPoints(roomId).map((tile) => ({ ...tile, back: "south" }));
  return [...staff, ...visitors];
}

/**
 * Xianxia decor tiles, one signature piece per room matching its function
 * (relative coords within the room rect). Every room also has an incense
 * burner in its southeast corner. Decor tiles BLOCK walking, like
 * furniture — a walker must route around the pill furnace, not through
 * it — so none may sit on the door axis (col+4), a work point, a desk,
 * the cabinet, or a staff tile. The burner sits in the southeast corner
 * (6,3), not the northwest (1,1): the northwest tile is the only northern
 * approach to the western work point, and blocking it isolated that
 * work point. Room 02's formation circle is floor paint, not an object,
 * so it has no tile here.
 */
const ROOM_DECOR = {
  "02": { kind: "command-banner", col: 6, row: 1 },
  "03": { kind: "reading-stand", col: 3, row: 2 },
  "04": { kind: "jade-orb-display", col: 3, row: 2 },
  "05": { kind: "pill-furnace", col: 3, row: 2 },
  "06": { kind: "sand-table", col: 3, row: 2 },
  "07": { kind: "scene-mirror", col: 6, row: 1 },
  "08": { kind: "brush-rack", col: 6, row: 1 },
  "09": { kind: "whetstone", col: 3, row: 2 },
  "10": { kind: "jade-bench", col: 3, row: 2 },
  "12": { kind: "scroll-altar", col: 3, row: 2 },
  // The hall is not in this map: its decor (counter, burner, canteen
  // tables) is absolute — see getDecorTiles.
};

/** Decor tiles for a room: the incense burner plus its signature piece. The hall's decor is absolute (it is not a room plot): the burner, the guidance counter and the two canteen tables. */
export function getDecorTiles(roomId) {
  const rect = RECT_BY_ID.get(roomId);
  if (!rect) return [];
  if (roomId === GREAT_HALL_ROOM_ID) {
    return [
      { col: 26, row: 16, kind: "incense-burner" },
      { col: 24, row: 14, kind: "guidance-counter" },
      ...HALL_CANTEEN_TABLES.map((table) => ({ ...table, kind: "canteen-table" })),
    ];
  }
  const tiles = [{ col: rect.col + 6, row: rect.row + 3, kind: "incense-burner" }];
  const decor = ROOM_DECOR[roomId];
  if (decor) {
    tiles.push({ col: rect.col + decor.col, row: rect.row + decor.row, kind: decor.kind });
  }
  return tiles;
}

/**
 * The main entrance gate in the middle of the south edge (row 21): two
 * pillars flank the spawn tile along the edge, with the spawn between
 * them under the beam. Every request enters here and walks to the great
 * hall (the room plot just north of the gate); finished runs leave
 * through the same gate. The pillar tiles are blocked, so walkers enter
 * and leave through the spawn itself, never through a pillar.
 */
export function getGateTiles() {
  return {
    spawn: { col: 19, row: 21 },
    pillars: [
      { col: 18, row: 21 },
      { col: 20, row: 21 },
    ],
  };
}

/** Where a new worker enters the office: just inside the main gate. */
export function getSpawnTile() {
  return { ...getGateTiles().spawn };
}

/**
 * The perimeter wall: the foundation-edge tiles that carry a wall. Where
 * a room touches the edge, the room's own outer wall is the perimeter
 * wall (see isPerimeterWall); these tiles close the gaps the rooms leave:
 * the garden's north and west edges (the garden becomes a walled garden,
 * still entered from the south and east corridors), the corridor mouths
 * on the north, east and west edges, and the hall's south edge east of
 * the gate. The gate itself (cols 18-20, row 17) stays open — it is the
 * only entrance. Each tile carries the edge it sits on, so the renderer
 * shades it by the light angle (light from the southwest: the
 * southwest-facing faces are lighter). The northwest corner (0,0)
 * appears twice — once per edge — so both of its edges get a wall.
 */
export function getPerimeterWallTiles() {
  const tiles = [];
  // North edge (row 0): the garden's north edge (cols 0-7) and the three
  // vertical corridor mouths (cols 8-9, 18-19, 28-29).
  for (const col of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 18, 19, 28, 29]) {
    tiles.push({ col, row: 0, edge: "north" });
  }
  // East edge (col 37): the two horizontal corridor mouths.
  for (const row of [5, 6, 12]) {
    tiles.push({ col: GRID_COLS - 1, row, edge: "east" });
  }
  // South edge (row 17): the vertical corridor mouth between rooms 09
  // and 10 (cols 8-9), and the hall's south edge east of the gate
  // (cols 21-29). The gate (cols 18-20) stays open.
  for (const col of [8, 9, 21, 22, 23, 24, 25, 26, 27, 28, 29]) {
    tiles.push({ col, row: GRID_ROWS - 1, edge: "south" });
  }
  // West edge (col 0): the garden's west edge (rows 1-4; row 0 is the
  // northwest corner, already listed as north) and the two horizontal
  // corridor mouths (rows 5-6, 12).
  for (const row of [0, 1, 2, 3, 4, 5, 6, 12]) {
    tiles.push({ col: 0, row, edge: "west" });
  }
  return tiles;
}

const PERIMETER_WALL_SET = new Set(
  getPerimeterWallTiles().map((tile) => `${tile.col},${tile.row}`),
);

function isPerimeterWallTile(col, row) {
  return PERIMETER_WALL_SET.has(`${col},${row}`);
}

function isPerimeterWall(col, row) {
  for (const rect of ROOM_RECTS) {
    // The great hall is open — no walls at all.
    if (rect.id === GREAT_HALL_ROOM_ID) continue;
    const onEdge =
      (row === rect.row || row === rect.row + rect.h - 1) &&
      col >= rect.col &&
      col < rect.col + rect.w;
    const onSide =
      (col === rect.col || col === rect.col + rect.w - 1) &&
      row >= rect.row &&
      row < rect.row + rect.h;
    if (!onEdge && !onSide) continue;
    const door = getDoorTile(rect.id);
    if (door.col === col && door.row === row) return false;
    return true;
  }
  return false;
}

function isFurniture(col, row) {
  for (const rect of ROOM_RECTS) {
    for (const tile of getFurnitureTiles(rect.id)) {
      if (tile.col === col && tile.row === row) return true;
    }
  }
  return false;
}

function isDecor(col, row) {
  for (const rect of ROOM_RECTS) {
    for (const tile of getDecorTiles(rect.id)) {
      if (tile.col === col && tile.row === row) return true;
    }
  }
  return false;
}

function isHallTree(col, row) {
  return col === HALL_TREE_TILE.col && row === HALL_TREE_TILE.row;
}

function isGardenBlocked(col, row) {
  if (col === GARDEN_BENCH.col && row === GARDEN_BENCH.row) return true;
  return GARDEN_TREES.some((tree) => tree.col === col && tree.row === row);
}

function isGatePillar(col, row) {
  return getGateTiles().pillars.some((pillar) => pillar.col === col && pillar.row === row);
}

/** A tile is walkable when it is inside the grid, not a wall, not furniture, not decor, not the hall tree, not a garden tree/bench, and not a gate pillar. */
export function isWalkable(col, row) {
  if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return false;
  if (isPerimeterWall(col, row)) return false;
  if (isPerimeterWallTile(col, row)) return false;
  if (isFurniture(col, row)) return false;
  if (isDecor(col, row)) return false;
  if (isHallTree(col, row)) return false;
  if (isGardenBlocked(col, row)) return false;
  if (isGatePillar(col, row)) return false;
  return true;
}

export function roomAt(col, row) {
  for (const rect of ROOM_RECTS) {
    if (
      col >= rect.col &&
      col < rect.col + rect.w &&
      row >= rect.row &&
      row < rect.row + rect.h
    ) {
      return rect.id;
    }
  }
  return null;
}

/** Center of a tile diamond in world (pixel) coordinates. */
export function gridToIso(col, row) {
  return {
    x: ORIGIN_X + (col - row) * (TILE_W / 2),
    y: ORIGIN_Y + (col + row) * (TILE_H / 2),
  };
}

/** Inverse of gridToIso: world coordinates -> tile (floored, may be out of bounds). */
export function isoToGrid(x, y) {
  const dx = (x - ORIGIN_X) / (TILE_W / 2);
  const dy = (y - ORIGIN_Y) / (TILE_H / 2);
  return {
    col: Math.floor((dx + dy) / 2),
    row: Math.floor((dy - dx) / 2),
  };
}
