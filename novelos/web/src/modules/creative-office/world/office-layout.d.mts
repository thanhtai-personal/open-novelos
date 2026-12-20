export interface GridTile {
  col: number;
  row: number;
}

export interface IsoPoint {
  x: number;
  y: number;
}

export interface RoomRect {
  id: string;
  col: number;
  row: number;
  w: number;
  h: number;
}

export interface FurnitureTile extends GridTile {
  kind: "desk" | "cabinet";
}

export declare const TILE_W: number;
export declare const TILE_H: number;
export declare const GRID_COLS: number;
export declare const GRID_ROWS: number;
export declare const WALL_HEIGHT: number;
export declare const ORIGIN_X: number;
export declare const ORIGIN_Y: number;
export declare const WORLD_W: number;
export declare const WORLD_H: number;

export declare function getRoomRect(roomId: string): RoomRect | undefined;
export declare function getAllRoomRects(): readonly RoomRect[];
export declare function getDoorTile(roomId: string): GridTile | null;
export declare function getFurnitureTiles(roomId: string): FurnitureTile[];
export declare function getWorkPoints(roomId: string): GridTile[];
export declare function getStaffTiles(roomId: string): GridTile[];
export interface ChairTile extends GridTile {
  /** Which side the backrest sits on: "north" for staff, "south" for visitors. */
  back: "north" | "south";
}
export declare function getChairTiles(roomId: string): ChairTile[];
export interface DecorTile extends GridTile {
  kind:
    | "incense-burner"
    | "guidance-counter"
    | "canteen-table"
    | "command-banner"
    | "reading-stand"
    | "jade-orb-display"
    | "pill-furnace"
    | "sand-table"
    | "scene-mirror"
    | "brush-rack"
    | "whetstone"
    | "jade-bench"
    | "scroll-altar";
}
export declare function getDecorTiles(roomId: string): DecorTile[];
export interface HallRect {
  col: number;
  row: number;
  w: number;
  h: number;
}
export declare const GREAT_HALL_ROOM_ID: string;
export declare function getGreatHallRect(): HallRect;
export declare function getGreatHallTreeTile(): GridTile;
export declare function getPerimeterWallTiles(): Array<GridTile & { edge: "north" | "east" | "south" | "west" }>;
export interface GardenRect {
  col: number;
  row: number;
  w: number;
  h: number;
}
export declare function getGardenRect(): GardenRect;
export declare function getGardenTrees(): GridTile[];
export declare function getGardenBench(): GridTile;
export interface GateTiles {
  spawn: GridTile;
  pillars: GridTile[];
}
export declare function getGateTiles(): GateTiles;
export declare function getSpawnTile(): GridTile;
export declare function isWalkable(col: number, row: number): boolean;
export declare function roomAt(col: number, row: number): string | null;
export declare function gridToIso(col: number, row: number): IsoPoint;
export declare function isoToGrid(x: number, y: number): GridTile;
