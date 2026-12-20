import { confirmOutlineChapterizationReview, mutateStoryGraph } from "@/modules/studio/infrastructure/story-graph-editor.functions";

export const storyGraphEditorApi = { mutateStoryGraph, confirmOutlineChapterizationReview } as const;
