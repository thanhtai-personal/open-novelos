import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const chapterSchema = z.object({ projectId: z.string().min(1), chapter: z.number().int().positive() });

export const getChapterContentVersions = createServerFn({ method: "POST" }).validator(chapterSchema).handler(async ({ data }) => {
  const server = await import("@/modules/authoring/infrastructure/content-versions.server");
  return server.getChapterContentVersionsServer(data.projectId, data.chapter);
});

export const resetDraftFromRaw = createServerFn({ method: "POST" }).validator(chapterSchema).handler(async ({ data }) => {
  const server = await import("@/modules/authoring/infrastructure/content-versions.server");
  return server.resetDraftFromRawServer(data.projectId, data.chapter);
});

export const publishDraftToReady = createServerFn({ method: "POST" }).validator(chapterSchema).handler(async ({ data }) => {
  const server = await import("@/modules/authoring/infrastructure/content-versions.server");
  return server.publishDraftToReadyServer(data.projectId, data.chapter);
});

export const activateReadyChapter = createServerFn({ method: "POST" }).validator(chapterSchema.extend({ readyPath: z.string().min(1).max(1000) })).handler(async ({ data }) => {
  const server = await import("@/modules/authoring/infrastructure/content-versions.server");
  return server.activateReadyChapterServer(data.projectId, data.chapter, data.readyPath);
});
