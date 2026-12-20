import { useEffect, useMemo, useRef, useState } from "react";
import { aiJobsService } from "@/modules/studio/services/ai-jobs.service";
import { useAiJobs } from "@/modules/studio/presentation/context/AiJobsContext";
import { latestLivingOutlineSession } from "@/modules/studio/presentation/utils/livingOutlineSession.mjs";
import { buildGptFallbackPrompt } from "@/modules/studio/domain/gpt-fallback-prompt.mjs";
import { localSaveOutcomeMessage, syncAiGeneratedLocalStoryGraphToCloud } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

const OUTLINE_ACTIONS = new Set([
  "outline-futures-generate",
  "outline-future-select",
  "outline-future-engineer",
  "outline-next-approve",
]);

export function useOutlineAiActions({
  projectId,
  remoteProjectId,
  activeNodeId,
  allowRoot,
  aiReady,
  reload,
}: {
  projectId: string;
  remoteProjectId?: string | null;
  activeNodeId: string | null;
  allowRoot: boolean;
  aiReady: boolean;
  reload: () => Promise<unknown>;
}) {
  const { jobs, upsertJob, refreshJobs } = useAiJobs();
  const { t } = useUiLanguage();
  const [instruction, setInstruction] = useState("");
  const [notice, setNotice] = useState("");
  const [fallbackPrompt, setFallbackPrompt] = useState("");
  const seen = useRef(new Set<string>());

  const outlineJobs = useMemo(() => jobs.filter((job) => OUTLINE_ACTIONS.has(job.action)), [jobs]);
  const activeJob = outlineJobs.find((job) => job.status === "queued" || job.status === "running") ?? null;
  const session = useMemo(() => latestLivingOutlineSession(outlineJobs), [outlineJobs]);
  const canEngineer = session?.status === "ROUTE_SELECTED";
  const canApprove = session?.status === "ENGINEERING_REVIEW";

  function prepareFallback(task: string) {
    setFallbackPrompt(buildGptFallbackPrompt({
      projectId,
      task,
      instruction,
      context: `Active outline anchor: ${activeNodeId ?? "project root"}. Living Outline session: ${session?.sessionId ?? "none"}.`,
    }));
  }

  useEffect(() => {
    const finished = outlineJobs.filter((job) => ["completed", "failed", "interrupted"].includes(job.status) && !seen.current.has(job.id));
    if (!finished.length) return;
    void (async () => {
      for (const job of finished) {
        seen.current.add(job.id);
        let message = job.status === "completed" ? job.message : `Lỗi: ${job.error?.message ?? job.message}`;
        // Approval writes the canonical story graph into Local first. Push that
        // graph to Cloud immediately so GPT-authored outline changes are
        // reviewable from either connected workspace.
        if (job.status === "completed" && job.action === "outline-next-approve") {
          const cloud = await syncAiGeneratedLocalStoryGraphToCloud(remoteProjectId);
          message = `${message} ${localSaveOutcomeMessage(cloud, t)}`;
        }
        setNotice(message);
      }
      await reload();
    })();
  }, [outlineJobs, reload, remoteProjectId, t]);

  async function explore() {
    if (!activeNodeId && !allowRoot) {
      setNotice("Hãy chọn một node dàn ý làm anchor trước khi tạo node kế tiếp.");
      return;
    }
    if (!aiReady) {
      prepareFallback("Explore 3–5 structurally different possible futures from the selected story outline anchor. Keep each candidate non-canon and describe trade-offs for the author.");
      return;
    }
    setFallbackPrompt("");
    setNotice("");
    try {
      upsertJob(await aiJobsService.start(projectId, "outline-futures-generate", 1, instruction, undefined, activeNodeId ?? undefined));
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không khởi tạo được AI job dàn ý.");
      prepareFallback("Explore several structurally different possible futures from the active outline anchor; keep them non-canon and explain trade-offs.");
    }
  }

  async function select(candidateId: string) {
    if (!aiReady) {
      prepareFallback(`Develop a proposal for the selected Living Outline route ${candidateId}. Keep it pending for author review; do not change approved source.`);
      return;
    }
    setFallbackPrompt("");
    setNotice("");
    try {
      upsertJob(await aiJobsService.start(projectId, "outline-future-select", 1, "", undefined, undefined, candidateId, session?.sessionId));
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không chọn được causal future.");
      prepareFallback(`Develop route ${candidateId} into a review-ready outline proposal without changing approved source.`);
    }
  }

  async function engineer() {
    if (!aiReady) {
      prepareFallback("Engineer the author-selected Living Outline route into a coherent outline proposal, preserving the route’s causal commitments and keeping it pending for review.");
      return;
    }
    setFallbackPrompt("");
    setNotice("");
    try {
      upsertJob(await aiJobsService.start(projectId, "outline-future-engineer", 1, "", undefined, undefined, undefined, session?.sessionId));
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không engineering được causal future đã chọn.");
      prepareFallback("Engineer the selected route into a coherent outline proposal and preserve the author's causal commitments.");
    }
  }

  async function approve() {
    if (!aiReady) {
      prepareFallback("Review the current outline proposal for internal consistency and prepare a review-ready version. Do not approve or write it into source; the author will decide.");
      return;
    }
    setFallbackPrompt("");
    if (!session?.sessionId) {
      setNotice("Living Outline session không còn xác định; hãy reload trước khi duyệt.");
      return;
    }
    setNotice("");
    try {
      upsertJob(await aiJobsService.start(projectId, "outline-next-approve", 1, "", undefined, undefined, undefined, session.sessionId));
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không duyệt được đề xuất dàn ý.");
      prepareFallback("Review the current outline proposal for consistency and prepare a review-ready version. The author decides whether it is approved.");
    }
  }

  async function cancel() {
    if (!activeJob) return;
    try {
      upsertJob(await aiJobsService.cancel(projectId, activeJob.id));
      await refreshJobs();
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không hủy được AI job dàn ý.");
    }
  }

  return {instruction,setInstruction,notice,fallbackPrompt,setFallbackPrompt,activeJob,session,canEngineer,canApprove,explore,select,engineer,approve,cancel};
}
