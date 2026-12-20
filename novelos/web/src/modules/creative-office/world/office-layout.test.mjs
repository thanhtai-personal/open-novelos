/**
 * Office layout + pathfinding tests (spec §2, §2.1).
 *
 * Workers must move along valid paths only: never through walls or furniture.
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  GRID_COLS,
  GRID_ROWS,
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
  getSpawnTile,
  getStaffTiles,
  getWorkPoints,
  gridToIso,
  isWalkable,
  isoToGrid,
  roomAt,
} from "./office-layout.mjs";
import { findPath, findPathToNearest } from "./navigation/pathfinding.mjs";

test("the office has 10 equal rooms + the great hall, which is the only bigger space", () => {
  const rects = getAllRoomRects();
  assert.equal(rects.length, 11);
  assert.deepEqual(
    rects.map((rect) => rect.id),
    ["02", "03", "04", "05", "06", "07", "08", "09", "10", "hall", "12"],
  );
  for (const rect of rects) {
    if (rect.id === GREAT_HALL_ROOM_ID) {
      // The hall is not a room plot: the open space between rooms 10
      // and 12 (12 wide), down to the gate — the only bigger space.
      assert.deepEqual(
        { col: rect.col, row: rect.row, w: rect.w, h: rect.h },
        { col: 18, row: 13, w: 12, h: 9 },
      );
      continue;
    }
    // Every room is the same size: 8 wide, 5 deep.
    assert.equal(rect.w, 8);
    assert.equal(rect.h, 5);
  }
  // The rooms are pushed out to the outer edge of the foundation — no
  // outer margin, in line with the main gate on the south edge: the
  // west rooms touch col 0, the east rooms touch the last column, and
  // the north rooms touch row 0.
  const westRooms = rects.filter((r) => r.id === "05" || r.id === "09");
  const eastRooms = rects.filter((r) => r.id === "04" || r.id === "08" || r.id === "12");
  const northRooms = rects.filter((r) => r.id === "02" || r.id === "03" || r.id === "04");
  for (const room of westRooms) assert.equal(room.col, 0);
  for (const room of eastRooms) assert.equal(room.col + room.w, GRID_COLS);
  for (const room of northRooms) assert.equal(room.row, 0);
  // The northwest plot is the garden, not a room.
  assert.equal(roomAt(0, 0), null);
  assert.equal(roomAt(7, 4), null);
  // Rooms 10 and 12 flank the hall with no corridor between: room 10's
  // east wall and room 12's west wall are the hall's side walls in the
  // north half (the rooms are 5 deep, the hall is 9).
  const hall = rects.find((r) => r.id === GREAT_HALL_ROOM_ID);
  const room10 = rects.find((r) => r.id === "10");
  const room12 = rects.find((r) => r.id === "12");
  assert.equal(room10.col + room10.w, hall.col);
  assert.equal(hall.col + hall.w, room12.col);
  assert.equal(room10.row, hall.row);
  assert.equal(room12.row, hall.row);
  assert.ok(room10.row + room10.h - 1 < hall.row + hall.h - 1);
  assert.ok(room12.row + room12.h - 1 < hall.row + hall.h - 1);
});

test("every walled room has exactly one walkable door and walled perimeter; the hall is open", () => {
  for (const rect of getAllRoomRects()) {
    if (rect.id === GREAT_HALL_ROOM_ID) {
      // No door, no walls: the whole perimeter stays walkable — except
      // the two gate pillars on the hall's south edge (blocked by the
      // gate, not by a wall).
      assert.equal(getDoorTile(rect.id), null);
      const pillars = getGateTiles().pillars;
      for (let col = rect.col; col < rect.col + rect.w; col += 1) {
        for (const row of [rect.row, rect.row + rect.h - 1]) {
          if (pillars.some((p) => p.col === col && p.row === row)) continue;
          assert.ok(isWalkable(col, row), `hall perimeter (${col},${row}) must stay open`);
        }
      }
      continue;
    }
    const door = getDoorTile(rect.id);
    assert.ok(isWalkable(door.col, door.row), `room ${rect.id} door must be walkable`);
    // The other perimeter tiles are walls.
    let wallCount = 0;
    for (let col = rect.col; col < rect.col + rect.w; col += 1) {
      for (const row of [rect.row, rect.row + rect.h - 1]) {
        if (col === door.col && row === door.row) continue;
        assert.equal(isWalkable(col, row), false, `room ${rect.id} wall (${col},${row})`);
        wallCount += 1;
      }
    }
    assert.ok(wallCount > 0);
  }
});

test("furniture is blocked and work points are walkable", () => {
  for (const rect of getAllRoomRects()) {
    for (const tile of getFurnitureTiles(rect.id)) {
      assert.equal(isWalkable(tile.col, tile.row), false, `furniture ${rect.id}`);
      assert.equal(roomAt(tile.col, tile.row), rect.id);
    }
    const points = getWorkPoints(rect.id);
    assert.ok(points.length >= 2, `room ${rect.id} needs work points`);
    for (const point of points) {
      assert.equal(isWalkable(point.col, point.row), true, `work point ${rect.id}`);
      assert.equal(roomAt(point.col, point.row), rect.id);
    }
  }
  // The library, outline studio and handover room hold three workers.
  assert.equal(getWorkPoints("03").length, 3);
  assert.equal(getWorkPoints("06").length, 3);
  assert.equal(getWorkPoints("12").length, 3);
  assert.equal(getWorkPoints("hall").length, 2);
});

test("staff sit behind the desks, off the door axis; the hall has a receptionist and tea-drinkers", () => {
  for (const rect of getAllRoomRects()) {
    if (rect.id === GREAT_HALL_ROOM_ID) {
      const staff = getStaffTiles(rect.id);
      assert.equal(staff.length, 5);
      // One receptionist behind the guidance counter (24,14): same
      // column as the counter, one row north of it, on the hall's
      // north edge. Absolute — the hall is not a room plot.
      assert.deepEqual(staff[0], { col: 24, row: 13 });
      // Four canteen staff, one on each side of each tea table.
      assert.deepEqual(staff.slice(1), [
        { col: 22, row: 18 },
        { col: 22, row: 20 },
        { col: 25, row: 18 },
        { col: 25, row: 20 },
      ]);
      for (const tile of staff) {
        assert.ok(isWalkable(tile.col, tile.row), "hall staff tiles stay walkable");
        assert.equal(roomAt(tile.col, tile.row), GREAT_HALL_ROOM_ID);
      }
      continue;
    }
    const staff = getStaffTiles(rect.id);
    assert.equal(staff.length, 2);
    for (const tile of staff) {
      // Row+1, directly behind their desk; never on the door axis (col+4).
      assert.equal(tile.row, rect.row + 1);
      assert.notEqual(tile.col, rect.col + 4);
      assert.ok(isWalkable(tile.col, tile.row), "staff tiles stay walkable");
    }
    assert.deepEqual(
      staff.map((tile) => tile.col),
      [rect.col + 2, rect.col + 5],
    );
  }
});

test("each desk stands in front of one staff member (chair + desk are one set)", () => {
  for (const rect of getAllRoomRects()) {
    // The hall has no desks — its counter is decor, not furniture.
    if (rect.id === GREAT_HALL_ROOM_ID) {
      assert.equal(getFurnitureTiles(rect.id).length, 0);
      continue;
    }
    const desks = getFurnitureTiles(rect.id).filter((tile) => tile.kind === "desk");
    const staff = getStaffTiles(rect.id);
    assert.equal(desks.length, 2);
    // Same column, one row south of the staff tile: the staff sits AT
    // the desk, facing its monitor — never beside it.
    for (const desk of desks) {
      assert.ok(
        staff.some((tile) => tile.col === desk.col && tile.row === desk.row - 1),
        `desk at ${desk.col},${desk.row} has no staff behind it (${rect.id})`,
      );
    }
  }
});

test("xianxia decor is blocked and never sits on a used tile", () => {
  const kinds = new Set();
  for (const rect of getAllRoomRects()) {
    const decor = getDecorTiles(rect.id);
    // An incense burner in the southeast corner + one signature piece.
    // The hall also has its two canteen tables.
    assert.equal(decor.length, rect.id === GREAT_HALL_ROOM_ID ? 4 : 2, `room ${rect.id} decor`);
    assert.equal(decor[0].kind, "incense-burner");
    // The burner's spot is relative to the room — except the hall's,
    // which is absolute (the hall is not a room plot).
    assert.deepEqual(
      { col: decor[0].col, row: decor[0].row },
      rect.id === GREAT_HALL_ROOM_ID
        ? { col: 26, row: 16 }
        : { col: rect.col + 6, row: rect.row + 3 },
    );
    for (const tile of decor) {
      if (tile.kind !== "incense-burner") kinds.add(tile.kind);
    }
    const used = new Set([
      ...getFurnitureTiles(rect.id).map((tile) => `${tile.col},${tile.row}`),
      ...getWorkPoints(rect.id).map((tile) => `${tile.col},${tile.row}`),
      ...getStaffTiles(rect.id).map((tile) => `${tile.col},${tile.row}`),
    ]);
    for (const tile of decor) {
      assert.equal(isWalkable(tile.col, tile.row), false, `decor ${tile.kind} ${rect.id}`);
      assert.equal(roomAt(tile.col, tile.row), rect.id);
      // No decor on the door axis — except the hall's counter, which sits
      // on the hall's middle column (the hall has no door at all).
      if (rect.id !== GREAT_HALL_ROOM_ID) {
        assert.notEqual(tile.col, rect.col + 4, `decor on the door axis ${rect.id}`);
      }
      assert.ok(!used.has(`${tile.col},${tile.row}`), `decor on a used tile ${rect.id}`);
    }
    // Every work point is still reachable from the gate with decor blocked.
    const path = findPath(getSpawnTile(), getWorkPoints(rect.id)[0]);
    assert.ok(path && path.length > 1, `room ${rect.id} reachable with decor`);
  }
  // Every room's signature piece is a different xianxia object, plus the
  // canteen table the hall shares across its two tea tables.
  assert.equal(kinds.size, 12);
  assert.ok(kinds.has("guidance-counter"), "the hall's counter is a decor kind");
  assert.ok(kinds.has("canteen-table"), "the hall's canteen tables are a decor kind");
});

test("chairs: staff backs face the north wall, visitor backs face south", () => {
  for (const rect of getAllRoomRects()) {
    const chairs = getChairTiles(rect.id);
    if (rect.id === GREAT_HALL_ROOM_ID) {
      // The receptionist and the north-side tea-drinkers face south;
      // the south-side tea-drinkers face north toward their table;
      // visitors face north toward the counter.
      const byTile = new Map(chairs.map((chair) => [`${chair.col},${chair.row}`, chair.back]));
      assert.equal(byTile.get("24,13"), "north");
      assert.equal(byTile.get("22,18"), "north");
      assert.equal(byTile.get("25,18"), "north");
      assert.equal(byTile.get("22,20"), "south");
      assert.equal(byTile.get("25,20"), "south");
      assert.equal(byTile.get("24,15"), "south");
      assert.equal(byTile.get("26,15"), "south");
      assert.equal(chairs.length, getStaffTiles(rect.id).length + getWorkPoints(rect.id).length);
      for (const tile of chairs) {
        assert.ok(isWalkable(tile.col, tile.row), "chair tiles stay walkable");
      }
      continue;
    }
    const staff = chairs.filter((tile) => tile.back === "north");
    const visitors = chairs.filter((tile) => tile.back === "south");
    // One staff chair per staff member, on the staff tile.
    assert.deepEqual(
      staff.map(({ col, row }) => ({ col, row })),
      getStaffTiles(rect.id),
    );
    // One visitor chair per work point, on the work-point tile.
    assert.deepEqual(
      visitors.map(({ col, row }) => ({ col, row })),
      getWorkPoints(rect.id),
    );
    // Chairs are visual only: every chair tile stays walkable.
    for (const tile of chairs) {
      assert.ok(isWalkable(tile.col, tile.row), "chair tiles stay walkable");
    }
  }
});

test("the main gate is the spawn: walkable, and every room is reachable from it", () => {
  const gate = getGateTiles();
  assert.deepEqual(getSpawnTile(), gate.spawn);
  assert.ok(isWalkable(gate.spawn.col, gate.spawn.row));
  // The gate sits in the middle of the south edge (row 21): the spawn
  // is the middle tile of the edge, and the two pillars flank it along
  // the same row. The pillars are blocked — walkers pass through the
  // spawn itself, never through a pillar.
  assert.deepEqual(gate.spawn, { col: 19, row: GRID_ROWS - 1 });
  assert.equal(gate.pillars.length, 2);
  assert.ok(
    gate.pillars.some((p) => p.col === gate.spawn.col - 1 && p.row === gate.spawn.row),
    "one pillar west along row 21",
  );
  assert.ok(
    gate.pillars.some((p) => p.col === gate.spawn.col + 1 && p.row === gate.spawn.row),
    "one pillar east along row 21",
  );
  for (const pillar of gate.pillars) {
    assert.equal(isWalkable(pillar.col, pillar.row), false, "pillar tiles are blocked");
  }
  for (const rect of getAllRoomRects()) {
    const path = findPath(gate.spawn, getWorkPoints(rect.id)[0]);
    assert.ok(path && path.length > 1, `room ${rect.id} reachable from the gate`);
  }
});

test("the great hall is the open space between rooms 10 and 12, with the gate inside it", () => {
  const hall = getGreatHallRect();
  const tree = getGreatHallTreeTile();
  const gate = getGateTiles();
  // The hall is not a room plot: the space between rooms 10 and 12,
  // taking the corridors around it, down to the gate.
  assert.deepEqual(hall, { col: 18, row: 13, w: 12, h: 9 });
  const hallRect = getAllRoomRects().find((rect) => rect.id === GREAT_HALL_ROOM_ID);
  assert.deepEqual(
    { col: hallRect.col, row: hallRect.row, w: hallRect.w, h: hallRect.h },
    hall,
  );
  // The gate opens into the hall: the spawn and both pillars sit on
  // the hall's south edge, inside the hall.
  assert.equal(roomAt(gate.spawn.col, gate.spawn.row), GREAT_HALL_ROOM_ID);
  assert.equal(gate.spawn.row, hall.row + hall.h - 1);
  for (const pillar of gate.pillars) {
    assert.equal(roomAt(pillar.col, pillar.row), GREAT_HALL_ROOM_ID);
    assert.equal(pillar.row, hall.row + hall.h - 1);
  }
  // The hall's side walls are the two rooms' walls where they run
  // alongside it (rows 13-17, the rooms' depth); south of the rooms
  // (rows 18-21) the hall's sides open to the corridors.
  for (let row = hall.row; row < hall.row + hall.h; row += 1) {
    if (row <= 17) {
      assert.equal(isWalkable(17, row), false, `room 10 east wall (17,${row})`);
      assert.equal(isWalkable(30, row), false, `room 12 west wall (30,${row})`);
    } else {
      assert.ok(isWalkable(17, row), `south of room 10 (17,${row}) stays open`);
      assert.ok(isWalkable(30, row), `south of room 12 (30,${row}) stays open`);
    }
    // The hall's own edges stay open — except the west gate pillar,
    // which stands on the hall's southwest corner.
    if (!(row === gate.spawn.row && gate.pillars.some((p) => p.col === 18 && p.row === row))) {
      assert.ok(isWalkable(18, row), `hall west edge (18,${row}) stays open`);
    }
    assert.ok(isWalkable(29, row), `hall east edge (29,${row}) stays open`);
  }
  // The guidance counter stands in the hall, north of the first work
  // point, with the receptionist behind it.
  const counter = getDecorTiles(GREAT_HALL_ROOM_ID).find((tile) => tile.kind === "guidance-counter");
  assert.ok(counter, "the hall has a guidance counter");
  assert.deepEqual({ col: counter.col, row: counter.row }, { col: 24, row: 14 });
  assert.equal(isWalkable(counter.col, counter.row), false);
  const workPoint = getWorkPoints(GREAT_HALL_ROOM_ID)[0];
  assert.deepEqual(workPoint, { col: counter.col, row: counter.row + 1 });
  const staff = getStaffTiles(GREAT_HALL_ROOM_ID)[0];
  assert.deepEqual(staff, { col: counter.col, row: counter.row - 1 });
  // The tree stands inside the hall, is blocked, and never sits on the
  // gate spawn, the counter, or a work point.
  assert.ok(tree.col >= hall.col && tree.col < hall.col + hall.w);
  assert.ok(tree.row >= hall.row && tree.row < hall.row + hall.h);
  assert.equal(isWalkable(tree.col, tree.row), false);
  assert.notDeepEqual(tree, gate.spawn);
  assert.notDeepEqual(tree, counter);
  assert.equal(roomAt(tree.col, tree.row), GREAT_HALL_ROOM_ID);
  // The hall's south half is a canteen: two tea tables, blocked, with a
  // staff member sitting on each side of each table.
  const tables = getDecorTiles(GREAT_HALL_ROOM_ID).filter((tile) => tile.kind === "canteen-table");
  assert.equal(tables.length, 2);
  for (const table of tables) {
    assert.ok(table.col >= hall.col && table.col < hall.col + hall.w);
    assert.ok(table.row >= hall.row && table.row < hall.row + hall.h);
    assert.equal(isWalkable(table.col, table.row), false);
    const staffTiles = getStaffTiles(GREAT_HALL_ROOM_ID);
    assert.ok(staffTiles.some((s) => s.col === table.col && s.row === table.row - 1));
    assert.ok(staffTiles.some((s) => s.col === table.col && s.row === table.row + 1));
  }
  // Every room is still reachable from the gate with the tree blocked.
  for (const rect of getAllRoomRects()) {
    const path = findPath(gate.spawn, getWorkPoints(rect.id)[0]);
    assert.ok(path && path.length > 1, `room ${rect.id} reachable past the hall tree`);
  }
});

test("the garden fills the old guidance room's plot: trees and bench blocked, lawn walkable", () => {
  const garden = getGardenRect();
  assert.deepEqual(garden, { col: 0, row: 0, w: 8, h: 5 });
  const trees = getGardenTrees();
  assert.equal(trees.length, 3);
  for (const tree of trees) {
    assert.ok(tree.col >= garden.col && tree.col < garden.col + garden.w);
    assert.ok(tree.row >= garden.row && tree.row < garden.row + garden.h);
    assert.equal(isWalkable(tree.col, tree.row), false, "garden trees are blocked");
    assert.equal(roomAt(tree.col, tree.row), null, "the garden is not a room");
  }
  const bench = getGardenBench();
  assert.ok(bench.col >= garden.col && bench.col < garden.col + garden.w);
  assert.ok(bench.row >= garden.row && bench.row < garden.row + garden.h);
  assert.equal(isWalkable(bench.col, bench.row), false, "the garden bench is blocked");
  // The rest of the lawn is walkable — except the garden's north and
  // west edges, which carry the perimeter wall — and the garden is
  // reachable from the gate (entered from the south and east corridors).
  let walkableCount = 0;
  for (let col = garden.col; col < garden.col + garden.w; col += 1) {
    for (let row = garden.row; row < garden.row + garden.h; row += 1) {
      if (isWalkable(col, row)) walkableCount += 1;
    }
  }
  const wallInGarden = new Set(
    getPerimeterWallTiles()
      .filter(
        (tile) =>
          tile.col >= garden.col &&
          tile.col < garden.col + garden.w &&
          tile.row >= garden.row &&
          tile.row < garden.row + garden.h,
      )
      .map((tile) => `${tile.col},${tile.row}`),
  ).size;
  assert.equal(
    walkableCount,
    garden.w * garden.h - trees.length - 1 - wallInGarden,
  );
  const path = findPath(getSpawnTile(), { col: garden.col + 4, row: garden.row + 2 });
  assert.ok(path && path.length > 1, "the garden is reachable from the gate");
});

test("iso/grid conversion round-trips for every tile", () => {
  for (let col = 0; col < GRID_COLS; col += 1) {
    for (let row = 0; row < GRID_ROWS; row += 1) {
      const point = gridToIso(col, row);
      assert.deepEqual(isoToGrid(point.x, point.y), { col, row });
    }
  }
});

test("paths stay on walkable tiles and never cross walls or furniture", () => {
  const spawn = getSpawnTile();
  const target = getWorkPoints("12")[0];
  const path = findPath(spawn, target);
  assert.ok(path, "a path from the guidance room to the handover room must exist");
  assert.deepEqual(path[0], spawn);
  assert.deepEqual(path[path.length - 1], target);
  for (const tile of path) {
    assert.equal(isWalkable(tile.col, tile.row), true, `path tile (${tile.col},${tile.row})`);
  }
  // Steps are 4-directional neighbours.
  for (let i = 1; i < path.length; i += 1) {
    const step =
      Math.abs(path[i].col - path[i - 1].col) + Math.abs(path[i].row - path[i - 1].row);
    assert.equal(step, 1);
  }
});

test("every room work point is reachable from every other room", () => {
  const rects = getAllRoomRects();
  for (const from of rects) {
    for (const to of rects) {
      const path = findPath(getWorkPoints(from.id)[0], getWorkPoints(to.id)[0]);
      assert.ok(path, `no path from room ${from.id} to room ${to.id}`);
    }
  }
});

test("an unreachable goal returns null", () => {
  const wall = { col: 10, row: 0 }; // north-west corner wall of room 02
  assert.equal(isWalkable(wall.col, wall.row), false);
  assert.equal(findPath(getSpawnTile(), wall), null);
  assert.equal(findPath(getSpawnTile(), { col: -1, row: -1 }), null);
});

test("findPathToNearest picks the closest reachable work point", () => {
  const spawn = getSpawnTile();
  const points = getWorkPoints("02");
  const path = findPathToNearest(spawn, points);
  assert.ok(path);
  const direct = points.map((point) => findPath(spawn, point));
  const shortest = Math.min(...direct.map((candidate) => candidate.length));
  assert.equal(path.length, shortest);
});

test("the foundation edge is walled on all four sides except at the gate", () => {
  // The office is a walled compound: every foundation-edge tile is
  // either a room's outer wall, a perimeter wall tile, or the gate.
  // The gate gap (cols 18-20, row 17) is the only entrance: the spawn
  // tile stays walkable, the two pillars stay blocked.
  assert.equal(isWalkable(19, GRID_ROWS - 1), true, "the gate spawn stays open");
  assert.equal(isWalkable(18, GRID_ROWS - 1), false, "the west gate pillar is blocked");
  assert.equal(isWalkable(20, GRID_ROWS - 1), false, "the east gate pillar is blocked");
  const wallTiles = getPerimeterWallTiles();
  // 14 north + 3 east + 11 south + 8 west; the northwest corner (0,0)
  // is listed twice (once per edge), so 35 unique tiles.
  assert.equal(wallTiles.length, 36, "14 north + 3 east + 11 south + 8 west");
  assert.equal(
    new Set(wallTiles.map((tile) => `${tile.col},${tile.row}`)).size,
    35,
    "35 unique wall tiles",
  );
  for (const tile of wallTiles) {
    assert.equal(
      isWalkable(tile.col, tile.row),
      false,
      `${tile.col},${tile.row} (${tile.edge}) carries the perimeter wall`,
    );
  }
  // The whole edge is closed: no edge tile outside the gate gap is walkable.
  for (let col = 0; col < GRID_COLS; col += 1) {
    assert.equal(isWalkable(col, 0), false, `north edge ${col},0`);
    if (col < 18 || col > 20) {
      assert.equal(isWalkable(col, GRID_ROWS - 1), false, `south edge ${col},${GRID_ROWS - 1}`);
    }
  }
  for (let row = 0; row < GRID_ROWS; row += 1) {
    assert.equal(isWalkable(0, row), false, `west edge 0,${row}`);
    assert.equal(isWalkable(GRID_COLS - 1, row), false, `east edge ${GRID_COLS - 1},${row}`);
  }
  // Walling the edge must not strand any room: every work point is
  // still reachable from the gate.
  for (const rect of getAllRoomRects()) {
    for (const point of getWorkPoints(rect.id)) {
      assert.notEqual(
        findPath({ col: 19, row: 17 }, point),
        null,
        `${rect.id} work point ${point.col},${point.row} is still reachable`,
      );
    }
  }
});
