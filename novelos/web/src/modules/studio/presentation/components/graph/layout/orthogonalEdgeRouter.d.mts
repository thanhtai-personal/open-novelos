export type EdgeRoutePoint = { x: number; y: number };
export type EdgeObstacle = { x: number; y: number; width: number; height: number };

export function routeOrthogonalEdge(
  start: EdgeRoutePoint,
  end: EdgeRoutePoint,
  obstacles: EdgeObstacle[],
  clearance?: number,
): EdgeRoutePoint[];

export function routeAvoidsObstacles(
  points: EdgeRoutePoint[],
  obstacles: EdgeObstacle[],
  clearance?: number,
): boolean;
