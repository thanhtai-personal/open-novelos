import {
  cancelAiChapterJob,
  listAiChapterJobs,
  recoverAiChapterJob,
  rollbackAiChapterListJob,
  startAiChapterJob,
} from "@/modules/studio/infrastructure/ai-jobs.functions";

export const aiJobsApi = {
  listAiChapterJobs,
  startAiChapterJob,
  cancelAiChapterJob,
  rollbackAiChapterListJob,
  recoverAiChapterJob,
} as const;
