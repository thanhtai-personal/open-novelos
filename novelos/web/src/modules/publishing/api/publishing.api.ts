import { getLocalPublicStorySnapshot, getPublishingTracker, updatePublishingProgress } from "@/modules/publishing/infrastructure/publishing.functions";

export const publishingApi = {
  getPublishingTracker,
  updatePublishingProgress,
  getLocalPublicStorySnapshot,
} as const;
