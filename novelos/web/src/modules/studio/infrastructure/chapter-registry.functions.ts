import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const row = z.object({
  chapter: z.number().int().positive(), title: z.string().max(300), summary: z.string().max(12000), pov: z.string().max(1000),
  ending: z.string().max(5000), constraints: z.string().max(5000), sourcePath: z.string().max(1000).nullable().optional(),
});
const project = z.object({ projectId: z.string().min(1) });

export const getChapterRegistry = createServerFn({ method: "POST" }).validator(project).handler(async ({ data }) => {
  const server = await import("@/modules/studio/infrastructure/chapter-registry.server"); return server.getChapterRegistryServer(data.projectId);
});
export const saveChapterRegistryDraft = createServerFn({ method: "POST" }).validator(project.extend({ rows: z.array(row).max(5000) })).handler(async ({ data }) => {
  const server = await import("@/modules/studio/infrastructure/chapter-registry.server"); return server.saveChapterRegistryDraftServer(data.projectId, data.rows);
});
export const reloadChapterRegistryFromSource = createServerFn({ method: "POST" }).validator(project).handler(async ({ data }) => {
  const server = await import("@/modules/studio/infrastructure/chapter-registry.server"); return server.reloadChapterRegistryFromSourceServer(data.projectId);
});
export const createChapterRegistryReady = createServerFn({ method: "POST" }).validator(project).handler(async ({ data }) => {
  const server = await import("@/modules/studio/infrastructure/chapter-registry.server"); return server.createChapterRegistryReadyServer(data.projectId);
});
