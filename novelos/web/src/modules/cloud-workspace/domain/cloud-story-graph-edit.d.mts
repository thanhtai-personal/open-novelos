import type { StoryGraphMutation } from "@/modules/studio/domain/story-graph-editor.types";
import type { StoryGraphView } from "@/modules/studio/domain/studio.types";

export function emptyCloudStoryGraph(): StoryGraphView;
export function applyCloudStoryGraphMutation(
  graph: StoryGraphView | null | undefined,
  mutation: StoryGraphMutation,
): StoryGraphView;
