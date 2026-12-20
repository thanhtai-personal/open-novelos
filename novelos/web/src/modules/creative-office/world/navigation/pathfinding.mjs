/**
 * PathfindingService (spec §6.1).
 *
 * A* over the office walkability grid (office-layout.mjs). Workers move only
 * along paths this service returns, so they never cross walls or furniture
 * (§2.1). Pure functions — no Phaser, no DOM — unit-tested with node --test.
 */
import { GRID_COLS, GRID_ROWS, isWalkable } from "../office-layout.mjs";

const DIRECTIONS = [
  { col: 1, row: 0 },
  { col: -1, row: 0 },
  { col: 0, row: 1 },
  { col: 0, row: -1 },
];

function key(tile) {
  return `${tile.col},${tile.row}`;
}

function heuristic(a, b) {
  return Math.abs(a.col - b.col) + Math.abs(a.row - b.row);
}

/**
 * Shortest walkable path from start to goal (inclusive), or null when the goal
 * cannot be reached. Returns [{col,row}, ...] with the start tile first.
 */
export function findPath(start, goal) {
  if (!isWalkable(goal.col, goal.row)) return null;
  if (start.col === goal.col && start.row === goal.row) {
    return [{ col: start.col, row: start.row }];
  }
  const open = [{ ...start, g: 0, f: heuristic(start, goal) }];
  const cameFrom = new Map();
  const gScore = new Map([[key(start), 0]]);
  const closed = new Set();

  while (open.length > 0) {
    // Smallest-f first (the grid is tiny; a linear scan is fine).
    let bestIndex = 0;
    for (let i = 1; i < open.length; i += 1) {
      if (open[i].f < open[bestIndex].f) bestIndex = i;
    }
    const current = open.splice(bestIndex, 1)[0];
    const currentKey = key(current);
    if (closed.has(currentKey)) continue;
    closed.add(currentKey);

    if (current.col === goal.col && current.row === goal.row) {
      const path = [{ col: current.col, row: current.row }];
      let cursor = currentKey;
      while (cameFrom.has(cursor)) {
        cursor = cameFrom.get(cursor);
        const [col, row] = cursor.split(",").map(Number);
        path.unshift({ col, row });
      }
      return path;
    }

    for (const direction of DIRECTIONS) {
      const next = { col: current.col + direction.col, row: current.row + direction.row };
      if (
        next.col < 0 ||
        next.col >= GRID_COLS ||
        next.row < 0 ||
        next.row >= GRID_ROWS ||
        closed.has(key(next)) ||
        !isWalkable(next.col, next.row)
      ) {
        continue;
      }
      const tentativeG = gScore.get(currentKey) + 1;
      if (tentativeG < (gScore.get(key(next)) ?? Infinity)) {
        cameFrom.set(key(next), currentKey);
        gScore.set(key(next), tentativeG);
        open.push({ ...next, g: tentativeG, f: tentativeG + heuristic(next, goal) });
      }
    }
  }
  return null;
}

/** Shortest path from start to the nearest reachable tile in `goals`. */
export function findPathToNearest(start, goals) {
  let best = null;
  for (const goal of goals) {
    const path = findPath(start, goal);
    if (path && (!best || path.length < best.length)) best = path;
  }
  return best;
}
