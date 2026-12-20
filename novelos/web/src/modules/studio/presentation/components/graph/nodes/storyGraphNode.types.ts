import type { Node } from "@xyflow/react";
import type { StoryGraphNode } from "@/modules/studio/domain/studio.types";

export type StoryFlowPort = {
  id: string;
  type: "source" | "target";
  side: "top" | "right" | "bottom" | "left";
  offsetPercent: number;
  color: string;
};

export type StoryFlowNodeData = {
  storyNode: StoryGraphNode;
  ports: StoryFlowPort[];
};

export type StoryGraphFlowNodeType = "outline" | "chapter" | "foreshadow" | "canon" | "default";
export type StoryFlowNode = Node<StoryFlowNodeData, StoryGraphFlowNodeType>;
