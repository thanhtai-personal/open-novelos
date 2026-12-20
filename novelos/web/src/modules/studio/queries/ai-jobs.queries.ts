import { queryOptions } from "@tanstack/react-query";
import { aiJobsService } from "@/modules/studio/services/ai-jobs.service";
import type { AiChapterJob } from "@/modules/studio/domain/ai-jobs.types";

export const ACTIVE_JOB_POLL_INTERVAL_MS = 5_000;

export function shouldPollAiJobs(jobs: AiChapterJob[] | undefined): boolean {
  return Boolean(jobs?.some((job) => job.status === "queued" || job.status === "running"));
}

export const aiJobsQueryKeys = {
  all: ["ai-jobs"] as const,
  project: (projectId: string) => [...aiJobsQueryKeys.all, projectId] as const,
};

export function aiJobsQuery(projectId: string) {
  return queryOptions({
    queryKey: aiJobsQueryKeys.project(projectId),
    queryFn: () => aiJobsService.list(projectId),
    // An idle Studio tab must not ping Supabase through the API all day.
    // Query cache updates after job start/recovery resume polling automatically.
    refetchInterval: (query) =>
      shouldPollAiJobs(query.state.data) ? ACTIVE_JOB_POLL_INTERVAL_MS : false,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  });
}
