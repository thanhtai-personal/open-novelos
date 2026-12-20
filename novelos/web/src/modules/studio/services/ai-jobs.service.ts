import type { AiChapterJobAction } from "@/modules/studio/domain/ai-jobs.types";
import { aiJobsApi } from "@/modules/studio/api/ai-jobs.api";

export const aiJobsService = {
  list(projectId: string) {
    return aiJobsApi.listAiChapterJobs({ data: { projectId } });
  },
  start(projectId: string, action: AiChapterJobAction, chapter: number, instruction = "", toChapter?: number, anchorNodeId?: string, candidateId?: string, outlineSessionId?: string, ideaId?: string) {
    return aiJobsApi.startAiChapterJob({ data: { projectId, action, chapter, instruction, toChapter, anchorNodeId, candidateId, outlineSessionId, ideaId } });
  },
  cancel(projectId: string, jobId: string) {
    return aiJobsApi.cancelAiChapterJob({ data: { projectId, jobId } });
  },
  rollbackChapterList(projectId: string, jobId: string) {
    return aiJobsApi.rollbackAiChapterListJob({ data: { projectId, jobId } });
  },
  recover(projectId: string, jobId: string) {
    return aiJobsApi.recoverAiChapterJob({ data: { projectId, jobId } });
  },
};
