import type { StoryGraphNode } from "@/modules/studio/domain/studio.types";
import type { StoryNodePosition } from "@/modules/studio/presentation/components/graph/layout/buildOutlineGroupedPositions";

const OUTLINE_WIDTH = 340;
const OUTLINE_HEIGHT = 136;
const EPOCH_WIDTH = 190;
const GAP_X = 70;
const GAP_Y = 82;
const COLUMNS = 3;

export function buildWorldEpochOutlinePositions(nodes: StoryGraphNode[], epochId: string) {
  const positions = new Map<string, StoryNodePosition>();
  const outlines = nodes.filter((node) => node.kind === "outline");
  const columnCount = Math.max(1, Math.min(COLUMNS, outlines.length));
  const contentWidth = columnCount * OUTLINE_WIDTH + (columnCount - 1) * GAP_X;

  outlines.forEach((outline, index) => {
    positions.set(outline.id, {
      x: (index % columnCount) * (OUTLINE_WIDTH + GAP_X),
      y: Math.floor(index / columnCount) * (OUTLINE_HEIGHT + GAP_Y),
    });
  });

  const rows = Math.max(1, Math.ceil(outlines.length / columnCount));
  positions.set(epochId, {
    x: Math.max(0, (contentWidth - EPOCH_WIDTH) / 2),
    y: rows * (OUTLINE_HEIGHT + GAP_Y) + 40,
  });
  return positions;
}
