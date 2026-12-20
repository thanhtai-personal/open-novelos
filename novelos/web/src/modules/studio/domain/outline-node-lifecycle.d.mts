import type { StoryGraphNode } from "@/modules/studio/domain/studio.types";

type OutlineLifecycleNode = Pick<StoryGraphNode, "kind" | "status"> & {
  data?: unknown;
};

export function isRetiredOutlineNode(
  node: OutlineLifecycleNode | null | undefined,
): boolean;
export function isCurrentOutlineNode(
  node: OutlineLifecycleNode | null | undefined,
): boolean;
export function canSelectOutlineGraphNode(
  node: OutlineLifecycleNode | null | undefined,
): boolean;
