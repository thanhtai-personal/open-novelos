import type { StoryGraphNode, StoryGraphView } from "@/modules/studio/domain/studio.types";

export type OutlineHierarchyTreeRow = {
  node: StoryGraphNode;
  depth: number;
  level: number;
  semanticLevel: number | null;
  contextOnly: boolean;
  hasChildren: boolean;
  children: OutlineHierarchyTreeRow[];
};

export type OutlineStatusGroup = "current" | "pending" | "superseded" | "rejected";

export function outlineStatusGroup(node: StoryGraphNode): OutlineStatusGroup | null;

export function outlineStatusCounts(
  nodes: StoryGraphNode[],
): Record<OutlineStatusGroup, number>;

export function selectCurrentRefinementChildren(
  projectedNodes: StoryGraphNode[],
  fetchedNodes: StoryGraphNode[],
): StoryGraphNode[];

export function outlineDirectChildIds(
  graph: StoryGraphView | null | undefined,
  parentId: string,
): string[];

export function buildOutlineHierarchyTree(
  graph: StoryGraphView | null | undefined,
  visibleNodes: StoryGraphNode[],
  statusFilters?: OutlineStatusGroup[],
  expandableIds?: Set<string>,
  options?: {
    lazy?: boolean;
    loadedChildIdsByParent?: Record<string, string[]>;
  },
): OutlineHierarchyTreeRow[];
