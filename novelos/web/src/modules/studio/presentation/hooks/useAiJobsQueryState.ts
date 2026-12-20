import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import type { AiChapterJob } from "@/modules/studio/domain/ai-jobs.types";
import { aiJobsQuery, aiJobsQueryKeys } from "@/modules/studio/queries/ai-jobs.queries";

export function useAiJobsQueryState(projectId: string) {
  const queryClient = useQueryClient();
  const query = useQuery(aiJobsQuery(projectId));
  const jobs = query.data ?? [];

  const refreshJobs = useCallback(async () => {
    const result = await query.refetch();
    return result.data ?? [];
  }, [query.refetch]);

  const upsertJob = useCallback((job: AiChapterJob) => {
    queryClient.setQueryData<AiChapterJob[]>(aiJobsQueryKeys.project(projectId), (current = []) => (
      [job, ...current.filter((row) => row.id !== job.id)].slice(0, 80)
    ));
  }, [projectId, queryClient]);

  const activeJobs = useMemo(
    () => jobs.filter((job) => job.status === "queued" || job.status === "running"),
    [jobs],
  );

  return { jobs, activeJobs, refreshJobs, upsertJob };
}
