import type { StoryGraphEdge, StoryGraphNode } from "@/modules/studio/domain/studio.types";

export type OutlineGraphFilters = {
  activeNodeId: string | null;
  kind: string;
  query: string;
  status: string;
};

export function selectOutlineScreenNodes(
  nodes: StoryGraphNode[],
  edges: StoryGraphEdge[],
  filters: OutlineGraphFilters,
): StoryGraphNode[];

export function selectChapterScreenNodes(
  nodes: StoryGraphNode[],
  edges: StoryGraphEdge[],
  chapterIds: string[],
  activeNodeId: string | null,
  limit?: number,
): StoryGraphNode[];
