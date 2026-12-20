import type { PublishingProgress } from "@/modules/publishing/domain/publishing.types";
import { publishingApi } from "@/modules/publishing/api/publishing.api";

export const publishingService = {
  localSnapshot(projectId: string) {
    return publishingApi.getLocalPublicStorySnapshot({ data: { projectId } });
  },
  tracker(projectId: string) {
    return publishingApi.getPublishingTracker({ data: { projectId } });
  },
  update(projectId: string, progress: PublishingProgress) {
    return publishingApi.updatePublishingProgress({ data: { projectId, progress } });
  },
};
