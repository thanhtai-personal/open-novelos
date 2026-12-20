import type { NodeProps } from "@xyflow/react";
import { StoryGraphNodeFrame } from "@/modules/studio/presentation/components/graph/nodes/StoryGraphNodeFrame";
import type { StoryFlowNode } from "@/modules/studio/presentation/components/graph/nodes/storyGraphNode.types";

export function CanonStoryGraphNode(props: NodeProps<StoryFlowNode>) {
  return <StoryGraphNodeFrame {...props} theme={{ titleClass: "text-xs" }} />;
}
