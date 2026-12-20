import type { StoryGraphEdge, StoryGraphNode } from "@/modules/studio/domain/studio.types";
import {
  OUTLINE_MAX_COLUMNS,
  OUTLINE_LEVEL_GAP_Y,
  OUTLINE_NODE_GAP_X,
  outlineResolutionSections,
} from "@/modules/studio/presentation/components/graph/layout/outlineResolution.mjs";

export type StoryNodePosition = {
  x: number;
  y: number;
};

const OUTLINE_WIDTH = 420;
const SECTION_GAP_Y = 120;

const COMPACT_NODE_WIDTH = 190;
const COMPACT_NODE_HEIGHT = 76;
const COMPACT_GAP_X = 24;
const COMPACT_GAP_Y = 24;

const KIND_ORDER = ["character", "foreshadow", "geography", "faction", "world", "canon"];

export function buildOutlineGroupedPositions(
  nodes: StoryGraphNode[],
  _edges: StoryGraphEdge[],
  order: Map<string, number>,
): Map<string, StoryNodePosition> {
  const positions = new Map<string, StoryNodePosition>();
  const outlineRows = outlineResolutionSections(nodes, order);
  const outlines = outlineRows.levels.flatMap((row) => row.nodes);

  if (!outlines.length) {
    return buildCompactFallback(nodes);
  }

  const rowCounts: number[] = [];
  const membersByLevel = new Map(outlineRows.levels.map((row) => [row.level, row.nodes]));
  for (const section of outlineRows.sections) {
    const members = membersByLevel.get(section.level) ?? [];
    members.forEach((node, index) => {
      const column = index % OUTLINE_MAX_COLUMNS;
      const row = Math.floor(index / OUTLINE_MAX_COLUMNS);
      positions.set(node.id, {
        x: 190 + column * (OUTLINE_WIDTH + OUTLINE_NODE_GAP_X),
        y: section.top + row * OUTLINE_LEVEL_GAP_Y,
      });
    });
    rowCounts.push(Math.min(OUTLINE_MAX_COLUMNS, Math.max(1, members.length)));
  }
  const unknownRowY = outlineRows.unclassifiedSection?.top ?? outlineRows.contentHeight;
  outlineRows.unclassified.forEach((node, index) => {
    const column = index % OUTLINE_MAX_COLUMNS;
    const row = Math.floor(index / OUTLINE_MAX_COLUMNS);
    positions.set(node.id, {
      x: 190 + column * (OUTLINE_WIDTH + OUTLINE_NODE_GAP_X),
      y: unknownRowY + row * OUTLINE_LEVEL_GAP_Y,
    });
  });
  if (outlineRows.unclassified.length) {
    rowCounts.push(Math.min(OUTLINE_MAX_COLUMNS, outlineRows.unclassified.length));
  }

  const outlineSpan = Math.max(
    OUTLINE_WIDTH,
    ...rowCounts.map((count) => Math.max(1, count) * OUTLINE_WIDTH + Math.max(0, count - 1) * OUTLINE_NODE_GAP_X),
  );

  const remaining = nodes.filter((node) => node.kind !== "outline");
  let nextY = outlineRows.contentHeight + SECTION_GAP_Y;
  for (const kind of KIND_ORDER) {
    const kindNodes = remaining.filter((node) => node.kind === kind);
    if (!kindNodes.length) continue;
    nextY = placeCompactGrid(positions, kindNodes, 0, nextY, outlineSpan) + SECTION_GAP_Y;
  }

  const otherNodes = remaining.filter((node) => !KIND_ORDER.includes(node.kind));
  if (otherNodes.length) {
    placeCompactGrid(positions, otherNodes, 0, nextY, outlineSpan);
  }

  return positions;
}

function placeCompactGrid(
  positions: Map<string, StoryNodePosition>,
  nodes: StoryGraphNode[],
  startX: number,
  startY: number,
  availableWidth: number,
) {
  if (!nodes.length) return startY;

  const columns = Math.max(
    2,
    Math.floor((availableWidth + COMPACT_GAP_X) / (COMPACT_NODE_WIDTH + COMPACT_GAP_X)),
  );

  [...nodes].sort(compareNodeLabel).forEach((node, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    positions.set(node.id, {
      x: startX + column * (COMPACT_NODE_WIDTH + COMPACT_GAP_X),
      y: startY + row * (COMPACT_NODE_HEIGHT + COMPACT_GAP_Y),
    });
  });

  const rows = Math.ceil(nodes.length / columns);
  return startY + rows * (COMPACT_NODE_HEIGHT + COMPACT_GAP_Y);
}

function buildCompactFallback(nodes: StoryGraphNode[]) {
  const positions = new Map<string, StoryNodePosition>();
  placeCompactGrid(positions, nodes, 0, 0, 1920);
  return positions;
}

function compareNodeLabel(a: StoryGraphNode, b: StoryGraphNode) {
  return (a.label || a.id).localeCompare(b.label || b.id, "vi");
}
