import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const actionSchema = z.enum(["chapter-seed", "chapter-write-segment", "chapter-approve", "chapter-list-generate", "outline-next-generate", "outline-futures-generate", "outline-future-select", "outline-future-engineer", "outline-next-approve", "story-workflow-outline"]);
const projectSchema = z.object({ projectId: z.string().min(1) });
const startSchema = z.object({ projectId: z.string().min(1), action: actionSchema, chapter: z.number().int().min(1).max(99999), instruction: z.string().max(8000).optional(), toChapter: z.number().int().min(1).max(99999).optional(), anchorNodeId: z.string().min(1).max(200).optional(), candidateId: z.string().min(1).max(200).optional(), outlineSessionId: z.string().min(1).max(200).optional(), ideaId: z.string().min(1).max(160).optional() });
const cancelSchema = z.object({ projectId: z.string().min(1), jobId: z.string().min(1).max(300) });

export const listAiChapterJobs = createServerFn({ method: "POST" }).validator(projectSchema).handler(async ({ data }) => { const server = await import("@/modules/studio/infrastructure/ai-jobs.server"); return server.listAiChapterJobsServer(data.projectId); });
export const startAiChapterJob = createServerFn({ method: "POST" }).validator(startSchema).handler(async ({ data }) => { const server = await import("@/modules/studio/infrastructure/ai-jobs.server"); return server.startAiChapterJobServer(data.projectId, data.action, data.chapter, data.instruction ?? "", data.toChapter, undefined, 1, data.anchorNodeId, data.candidateId, data.outlineSessionId, data.ideaId); });
export const cancelAiChapterJob = createServerFn({ method: "POST" }).validator(cancelSchema).handler(async ({ data }) => { const server = await import("@/modules/studio/infrastructure/ai-jobs.server"); return server.cancelAiChapterJobServer(data.projectId, data.jobId); });
export const rollbackAiChapterListJob = createServerFn({ method: "POST" }).validator(cancelSchema).handler(async ({ data }) => { const server = await import("@/modules/studio/infrastructure/ai-jobs.server"); return server.rollbackAiChapterListJobServer(data.projectId, data.jobId); });

export const recoverAiChapterJob = createServerFn({ method: "POST" }).validator(cancelSchema).handler(async ({ data }) => { const server = await import("@/modules/studio/infrastructure/ai-jobs.server"); return server.recoverAiChapterJobServer(data.projectId, data.jobId); });
