import type { StoryGraphNode } from "@/modules/studio/domain/studio.types";

export const OUTLINE_LEVEL_GAP_Y: number;
export const OUTLINE_NODE_GAP_X: number;
export const OUTLINE_MAX_COLUMNS: number;
export function outlineResolutionLevel(node: StoryGraphNode): number | null;
export function outlineResolutionLane(level: number, language?: string): string;
export function outlineResolutionRows(
  nodes: StoryGraphNode[],
  order?: Map<string, number>,
): { levels: Array<{ level: number; nodes: StoryGraphNode[] }>; unclassified: StoryGraphNode[] };
export function outlineResolutionSections(
  nodes: StoryGraphNode[],
  order?: Map<string, number>,
): {
  levels: Array<{ level: number; nodes: StoryGraphNode[] }>;
  unclassified: StoryGraphNode[];
  sections: Array<{ level: number; top: number; rowCount: number; count: number }>;
  unclassifiedSection: { top: number; rowCount: number; count: number } | null;
  contentHeight: number;
};
export function outlineResolutionCounts(nodes: StoryGraphNode[]): {
  counts: number[];
  extended: number;
  unclassified: number;
  populatedLevels: number;
};
export function outlineResolutionLabel(node: StoryGraphNode, language?: string): string;
