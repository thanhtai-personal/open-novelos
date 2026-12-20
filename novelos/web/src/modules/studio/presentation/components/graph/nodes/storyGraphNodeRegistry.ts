import { CanonStoryGraphNode } from "@/modules/studio/presentation/components/graph/nodes/CanonStoryGraphNode";
import { ChapterStoryGraphNode } from "@/modules/studio/presentation/components/graph/nodes/ChapterStoryGraphNode";
import { DefaultStoryGraphNode } from "@/modules/studio/presentation/components/graph/nodes/DefaultStoryGraphNode";
import { ForeshadowStoryGraphNode } from "@/modules/studio/presentation/components/graph/nodes/ForeshadowStoryGraphNode";
import { OutlineStoryGraphNode } from "@/modules/studio/presentation/components/graph/nodes/OutlineStoryGraphNode";
import type { StoryGraphFlowNodeType } from "@/modules/studio/presentation/components/graph/nodes/storyGraphNode.types";

export const storyGraphNodeTypes = {
  outline: OutlineStoryGraphNode,
  chapter: ChapterStoryGraphNode,
  foreshadow: ForeshadowStoryGraphNode,
  canon: CanonStoryGraphNode,
  default: DefaultStoryGraphNode,
};

const CANON_KINDS = new Set(["character", "geography", "faction", "world", "canon"]);

export function storyGraphNodeType(kind: string): StoryGraphFlowNodeType {
  if (kind === "outline" || kind === "chapter" || kind === "foreshadow") return kind;
  if (CANON_KINDS.has(kind)) return "canon";
  return "default";
}
