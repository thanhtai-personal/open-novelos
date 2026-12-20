import { BaseEdge, EdgeLabelRenderer, Position, useReactFlow, type Edge, type EdgeProps } from "@xyflow/react";
import type { CSSProperties } from "react";
import type { StoryFlowNode } from "@/modules/studio/presentation/components/graph/nodes/storyGraphNode.types";
import { routeAvoidsObstacles, routeOrthogonalEdge, type EdgeRoutePoint } from "@/modules/studio/presentation/components/graph/layout/orthogonalEdgeRouter.mjs";

export function ObstacleAvoidingEdge(props: EdgeProps<Edge>) {
  const { getNodes } = useReactFlow<StoryFlowNode, Edge>();
  const obstacles = getNodes()
    .filter((node) => node.id !== props.source && node.id !== props.target)
    .map((node) => ({
      x: node.position.x,
      y: node.position.y,
      width: node.measured?.width ?? node.width ?? styleSize(node.style?.width),
      height: node.measured?.height ?? node.height ?? styleSize(node.style?.height ?? node.style?.minHeight),
    }))
    .filter((node) => node.width > 0 && node.height > 0);

  const sourceStub = outwardPoint(props.sourceX, props.sourceY, props.sourcePosition, 30);
  const targetStub = outwardPoint(props.targetX, props.targetY, props.targetPosition, 30);
  const innerPath = routeOrthogonalEdge(sourceStub, targetStub, obstacles, 20);
  if (innerPath.length < 2) return null;
  const points = simplify([
    { x: props.sourceX, y: props.sourceY },
    sourceStub,
    ...innerPath.slice(1, -1),
    targetStub,
    { x: props.targetX, y: props.targetY },
  ]);
  if (!routeAvoidsObstacles(points, obstacles, 0)) return null;
  const path = roundedPath(points, 8);
  const labelPoint = pathMidpoint(points);
  const labelStyle = props.labelStyle as CSSProperties | undefined;
  const labelBgStyle = props.labelBgStyle as CSSProperties | undefined;
  const labelPadding = props.labelBgPadding ?? [4, 2];

  return (
    <>
      <BaseEdge
        id={props.id}
        path={path}
        markerStart={props.markerStart}
        markerEnd={props.markerEnd}
        interactionWidth={props.interactionWidth}
        style={{ ...props.style, strokeLinecap: "round", strokeLinejoin: "round" }}
      />
      {props.label ? (
        <EdgeLabelRenderer>
          <div
            className="nodrag nopan"
            style={{
              position: "absolute",
              pointerEvents: "none",
              transform: `translate(-50%, -50%) translate(${labelPoint.x}px, ${labelPoint.y}px)`,
              ...labelStyle,
              ...(props.labelShowBg ? { ...labelBgStyle, padding: `${labelPadding[1]}px ${labelPadding[0]}px`, borderRadius: `${props.labelBgBorderRadius ?? 4}px` } : {}),
            }}
          >
            {props.label}
          </div>
        </EdgeLabelRenderer>
      ) : null}
    </>
  );
}

function outwardPoint(x: number, y: number, side: Position, distance: number): EdgeRoutePoint {
  if (side === Position.Left) return { x: x - distance, y };
  if (side === Position.Right) return { x: x + distance, y };
  if (side === Position.Top) return { x, y: y - distance };
  return { x, y: y + distance };
}

function simplify(points: EdgeRoutePoint[]) {
  const result: EdgeRoutePoint[] = [];
  for (const current of points) {
    const previous = result.at(-1);
    if (previous && previous.x === current.x && previous.y === current.y) continue;
    const before = result.at(-2);
    if (before && previous && ((before.x === previous.x && previous.x === current.x) || (before.y === previous.y && previous.y === current.y))) result.pop();
    result.push(current);
  }
  return result;
}

function roundedPath(points: EdgeRoutePoint[], radius: number) {
  if (points.length < 2) return "";
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let index = 1; index < points.length - 1; index++) {
    const previous = points[index - 1];
    const corner = points[index];
    const next = points[index + 1];
    const beforeRadius = Math.min(radius, distance(previous, corner) / 2);
    const afterRadius = Math.min(radius, distance(corner, next) / 2);
    const before = toward(corner, previous, beforeRadius);
    const after = toward(corner, next, afterRadius);
    path += ` L ${before.x} ${before.y} Q ${corner.x} ${corner.y} ${after.x} ${after.y}`;
  }
  const last = points.at(-1)!;
  return `${path} L ${last.x} ${last.y}`;
}

function pathMidpoint(points: EdgeRoutePoint[]) {
  const segments = points.slice(1).map((point, index) => ({ from: points[index], to: point, length: distance(points[index], point) }));
  const total = segments.reduce((sum, segment) => sum + segment.length, 0);
  let remaining = total / 2;
  for (const segment of segments) {
    if (remaining <= segment.length) {
      const ratio = segment.length ? remaining / segment.length : 0;
      return { x: segment.from.x + (segment.to.x - segment.from.x) * ratio, y: segment.from.y + (segment.to.y - segment.from.y) * ratio };
    }
    remaining -= segment.length;
  }
  return points.at(-1)!;
}

function distance(a: EdgeRoutePoint, b: EdgeRoutePoint) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
function styleSize(value: unknown) { return typeof value === "number" ? value : 0; }
function toward(from: EdgeRoutePoint, to: EdgeRoutePoint, amount: number): EdgeRoutePoint {
  const length = distance(from, to);
  if (!length) return from;
  return { x: from.x + ((to.x - from.x) / length) * amount, y: from.y + ((to.y - from.y) / length) * amount };
}
