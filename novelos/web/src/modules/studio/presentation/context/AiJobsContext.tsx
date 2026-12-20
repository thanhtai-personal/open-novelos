import { createContext, useContext, useMemo, type ReactNode } from "react";
import type { AiChapterJob } from "@/modules/studio/domain/ai-jobs.types";
import { useAiJobsQueryState } from "@/modules/studio/presentation/hooks/useAiJobsQueryState";

type AiJobsContextValue = {
  jobs: AiChapterJob[];
  activeJobs: AiChapterJob[];
  refreshJobs: () => Promise<AiChapterJob[]>;
  upsertJob: (job: AiChapterJob) => void;
};

const AiJobsContext = createContext<AiJobsContextValue | null>(null);

export function AiJobsProvider({ projectId, children }: { projectId: string; children: ReactNode }) {
  const { jobs, activeJobs, refreshJobs, upsertJob } = useAiJobsQueryState(projectId);

  const value = useMemo(
    () => ({ jobs, activeJobs, refreshJobs, upsertJob }),
    [activeJobs, jobs, refreshJobs, upsertJob],
  );

  return <AiJobsContext.Provider value={value}>{children}</AiJobsContext.Provider>;
}

export function useAiJobs() {
  const value = useContext(AiJobsContext);
  if (!value) throw new Error("useAiJobs phải được dùng bên trong AiJobsProvider.");
  return value;
}
