import type { GridTile } from "../office-layout.mjs";

export declare function findPath(start: GridTile, goal: GridTile): GridTile[] | null;
export declare function findPathToNearest(
  start: GridTile,
  goals: readonly GridTile[],
): GridTile[] | null;
