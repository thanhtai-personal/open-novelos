import { useEffect, useMemo, useRef, useState } from "react";
import type { AiChapterJobAction } from "@/modules/studio/domain/ai-jobs.types";
import { aiJobsService } from "@/modules/studio/services/ai-jobs.service";
import { useAiJobs } from "@/modules/studio/presentation/context/AiJobsContext";
import { buildGptFallbackPrompt } from "@/modules/studio/domain/gpt-fallback-prompt.mjs";
import { syncLocalSaveToCloud, localSaveOutcomeMessage } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function useAuthorWritingJobs({
  projectId,
  chapter,
  reload,
  remoteProjectId,
}: {
  projectId: string;
  chapter: number;
  reload: () => Promise<unknown>;
  remoteProjectId?: string | null;
}) {
  const { jobs, refreshJobs, upsertJob } = useAiJobs();
  const { t } = useUiLanguage();
  const [notice, setNotice] = useState("");
  const [fallbackPrompt, setFallbackPrompt] = useState("");
  const completedSeen = useRef(new Set<string>());
  const initialized = useRef(false);

  const activeJob = useMemo(
    () => jobs.find((job) => job.chapter === chapter && (job.status === "queued" || job.status === "running")) ?? null,
    [chapter, jobs],
  );
  const recoverableJob = useMemo(
    () => jobs.find((job) => job.chapter === chapter && job.recoverable && ["interrupted", "failed", "cancelled"].includes(job.status)) ?? null,
    [chapter, jobs],
  );

  useEffect(() => {
    if (!initialized.current) {
      if (!jobs.length) return;
      for (const job of jobs) {
        if (["completed", "failed", "cancelled", "interrupted"].includes(job.status)) completedSeen.current.add(job.id);
      }
      initialized.current = true;
      return;
    }
    const newlyFinished = jobs.filter((job) =>
      job.chapter === chapter
      && ["completed", "failed", "interrupted"].includes(job.status)
      && !completedSeen.current.has(job.id),
    );
    if (!newlyFinished.length) return;
    void (async () => {
      for (const job of newlyFinished) {
        completedSeen.current.add(job.id);
        let notice = job.status === "completed"
          ? job.message
          : job.status === "interrupted"
            ? `Tác vụ bị gián đoạn: ${job.message}`
            : `Lỗi: ${job.error?.message ?? job.message}`;
        if (job.status === "completed") {
          const sourceRefs = sourceRefsFromJob(job);
          if (sourceRefs.length) {
            const cloud = await syncLocalSaveToCloud(remoteProjectId, sourceRefs);
            notice = `${notice} ${localSaveOutcomeMessage(cloud, t)}`;
          }
        }
        setNotice(notice);
        if (job.status === "failed") {
          setFallbackPrompt(buildGptFallbackPrompt({
            projectId,
            task: `Write the next requested prose segment for Chapter ${chapter}. The NovelOS AI job failed; provide a paste-ready result for author review.`,
          }));
        }
      }
      await reload();
    })();
  }, [chapter, jobs, reload, remoteProjectId, t]);

  async function start(action: AiChapterJobAction, instruction = "", aiReady = true) {
    setNotice("");
    if (!aiReady) {
      setFallbackPrompt(buildGptFallbackPrompt({
        projectId,
        task: `Write the next requested prose segment for Chapter ${chapter}. Continue from the current narrative cursor if one exists. Treat the outline as optional guidance.`,
        instruction,
      }));
      return;
    }
    setFallbackPrompt("");
    try {
      const job = await aiJobsService.start(projectId, action, chapter, instruction);
      upsertJob(job);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không tạo được AI job.");
      setFallbackPrompt(buildGptFallbackPrompt({
        projectId,
        task: `Write the next requested prose segment for Chapter ${chapter}. Continue from the current narrative cursor if one exists.`,
        instruction,
      }));
    }
  }

  async function cancelActive() {
    if (!activeJob) return;
    try {
      upsertJob(await aiJobsService.cancel(projectId, activeJob.id));
      await refreshJobs();
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không hủy được job.");
    }
  }

  async function recoverLast() {
    if (!recoverableJob) return;
    setNotice("");
    try {
      upsertJob(await aiJobsService.recover(projectId, recoverableJob.id));
      await refreshJobs();
      setNotice(`Đã khôi phục tác vụ từ ${recoverableJob.id}.`);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không khôi phục được tác vụ.");
    }
  }

  return { activeJob, recoverableJob, notice, fallbackPrompt, setFallbackPrompt, start, cancelActive, recoverLast };
}

function sourceRefsFromJob(job: { result?: unknown }): string[] {
  if (!job.result || typeof job.result !== "object" || Array.isArray(job.result)) return [];
  const result = job.result as Record<string, unknown>;
  const refs = new Set<string>();
  for (const key of ["file", "sourceFile", "outputFile", "draftFile", "readyFile", "proposalFile", "approvedFile"]) {
    if (typeof result[key] === "string" && result[key].trim()) refs.add(result[key].trim());
  }
  return [...refs];
}
