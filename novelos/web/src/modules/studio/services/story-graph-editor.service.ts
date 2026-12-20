import { storyGraphEditorApi } from "@/modules/studio/api/story-graph-editor.api";
import type { StoryGraphMutation } from "@/modules/studio/domain/story-graph-editor.types";

export const storyGraphEditorService = {
  mutate(projectId: string, mutation: StoryGraphMutation) {
    return storyGraphEditorApi.mutateStoryGraph({ data: { projectId, mutation } });
  },
  confirmOutlineChapterizationReview(projectId: string) {
    return storyGraphEditorApi.confirmOutlineChapterizationReview({ data: { projectId } });
  },
} as const;
