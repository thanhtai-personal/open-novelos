import test from "node:test";
import assert from "node:assert/strict";
import { routeAvoidsObstacles, routeOrthogonalEdge } from "./orthogonalEdgeRouter.mjs";

test("routes around a data node blocking a straight edge", () => {
  const obstacles = [{ x: 100, y: -40, width: 120, height: 80 }];
  const route = routeOrthogonalEdge({ x: 0, y: 0 }, { x: 320, y: 0 }, obstacles);

  assert.ok(route.length >= 4, "the route should detour around the node");
  assert.equal(routeAvoidsObstacles(route, obstacles), true);
});

test("routes around multiple blockers without crossing their clearance boxes", () => {
  const obstacles = [
    { x: 100, y: -30, width: 100, height: 60 },
    { x: 220, y: 10, width: 90, height: 60 },
  ];
  const route = routeOrthogonalEdge({ x: 0, y: 0 }, { x: 400, y: 0 }, obstacles);

  assert.equal(routeAvoidsObstacles(route, obstacles), true);
});

test("keeps routes direct when no node blocks the connection", () => {
  const route = routeOrthogonalEdge({ x: 0, y: 0 }, { x: 320, y: 0 }, []);

  assert.deepEqual(route, [{ x: 0, y: 0 }, { x: 320, y: 0 }]);
});
