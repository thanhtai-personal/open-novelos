import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const progressSchema = z.object({
  platformKey: z.string().min(1).max(100),
  label: z.string().max(300),
  targetLag: z.string().max(50),
  lastPublishedChapter: z.number().int().min(0),
  queuedChapter: z.number().int().min(0),
  monetization: z.string().max(200),
  status: z.string().min(1).max(100),
  lastPublishedAt: z.string().max(100),
  contentUrlOrId: z.string().max(2000),
});

export const getPublishingTracker = createServerFn({ method: "POST" })
  .validator(z.object({ projectId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/publishing/infrastructure/publishing.server");
    return server.getPublishingTrackerServer(data.projectId);
  });

export const updatePublishingProgress = createServerFn({ method: "POST" })
  .validator(z.object({ projectId: z.string().min(1), progress: progressSchema }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/publishing/infrastructure/publishing.server");
    return server.updatePublishingProgressServer(data.projectId, data.progress);
  });

export const getLocalPublicStorySnapshot = createServerFn({ method: "POST" })
  .validator(z.object({ projectId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/publishing/infrastructure/public-story-snapshot.server");
    return server.readLocalPublicStorySnapshotServer(data.projectId);
  });
