import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type FocusEvent } from "react";
import type { ChapterRegistryRow } from "@/modules/studio/domain/chapter-registry.types";
import { planOutlineChapterization } from "@/modules/studio/domain/outline-chapterization-policy.mjs";
import { aiJobsService } from "@/modules/studio/services/ai-jobs.service";
import { chapterRegistryService } from "@/modules/studio/services/chapter-registry.service";
import { storyGraphEditorService } from "@/modules/studio/services/story-graph-editor.service";
import { chapterRegistryQuery } from "@/modules/studio/queries/chapter-registry.queries";
import { useAiJobs } from "@/modules/studio/presentation/context/AiJobsContext";
import { chapterRegistryRowsForMode, resolveChapterRegistryDisplayMode } from "@/modules/studio/presentation/utils/chapterRegistryDisplayPolicy.mjs";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { useChapterListGraphBrowser } from "@/modules/studio/presentation/hooks/useChapterListGraphBrowser";
import { buildGptFallbackPrompt } from "@/modules/studio/domain/gpt-fallback-prompt.mjs";
import { syncLocalSaveToCloud, syncLocalStoryGraphToCloud, localSaveOutcomeMessage } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { syncChapterListDraftToCloud } from "@/modules/studio/presentation/hooks/chapter-list-cloud-sync";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export const CHAPTER_PAGE_SIZE = 30;
type ChapterRegistryDisplayMode = "draft" | "source";

export function emptyChapterRow(chapter: number): ChapterRegistryRow {
  return { chapter, title: "", summary: "", pov: "", ending: "", constraints: "", sourcePath: null };
}

export function useChapterListController(studio: StudioController) {
  const projectId = studio.data?.project.id ?? "";
  const registryQuery = useQuery(chapterRegistryQuery(projectId));
  const view = registryQuery.data ?? null;
  const refetchRegistry = registryQuery.refetch;
  const [rows, setRows] = useState<ChapterRegistryRow[]>([]);
  const [displayRowsOrigin, setDisplayRowsOrigin] = useState<ChapterRegistryDisplayMode>("draft");
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [fallbackPrompt, setFallbackPrompt] = useState("");
  const [fromChapter, setFromChapter] = useState(1);
  const [toChapter, setToChapter] = useState(10);
  const [instruction, setInstruction] = useState("");
  const [visibleStart, setVisibleStart] = useState(0);
  const [visibleCount, setVisibleCount] = useState(CHAPTER_PAGE_SIZE);
  const [goToChapter, setGoToChapter] = useState(1);
  const [pendingScrollChapter, setPendingScrollChapter] = useState<number | null>(null);
  const [highlightChapter, setHighlightChapter] = useState<number | null>(null);
  const [expandedRowIndex, setExpandedRowIndex] = useState<number | null>(null);
  const [jobActionBusy, setJobActionBusy] = useState<"start" | "confirm-review" | "cancel" | "rollback" | "recover" | "">("");
  const handledCompletion = useRef<string | null>(null);
  const { jobs, upsertJob, refreshJobs } = useAiJobs();
  const { t } = useUiLanguage();

  useEffect(() => {
    if (!registryQuery.data) return;
    const mode = resolveChapterRegistryDisplayMode(registryQuery.data) as ChapterRegistryDisplayMode;
    setDisplayRowsOrigin(mode);
    setRows(chapterRegistryRowsForMode(registryQuery.data, mode));
  }, [registryQuery.data, registryQuery.dataUpdatedAt]);

  const browser = useChapterListGraphBrowser(rows, studio.data?.storyGraph);
  const outlineChapterizationPlan = useMemo(
    () => planOutlineChapterization(studio.data?.storyGraph),
    [studio.data?.storyGraph],
  );
  const filteredRowEntries = browser.filteredRowEntries;
  const visibleRows = useMemo(
    () => filteredRowEntries.slice(visibleStart, visibleStart + visibleCount),
    [filteredRowEntries, visibleCount, visibleStart],
  );
  const visibleEnd = Math.min(filteredRowEntries.length, visibleStart + visibleCount);
  const hasMoreBefore = visibleStart > 0;
  const hasMoreAfter = visibleEnd < filteredRowEntries.length;

  const activeJob = useMemo(
    () => jobs.find((job) => job.action === "chapter-list-generate" && (job.status === "queued" || job.status === "running")) ?? null,
    [jobs],
  );
  const latestListJob = useMemo(
    () => jobs.find((job) => job.action === "chapter-list-generate" && ["completed", "failed", "cancelled", "interrupted"].includes(job.status)) ?? null,
    [jobs],
  );
  const recoverableListJob = useMemo(
    () => jobs.find((job) => job.action === "chapter-list-generate" && job.recoverable && ["interrupted", "failed", "cancelled"].includes(job.status)) ?? null,
    [jobs],
  );

  useEffect(() => {
    if (!latestListJob) return;
    if (handledCompletion.current == null) {
      handledCompletion.current = latestListJob.id;
      return;
    }
    if (handledCompletion.current === latestListJob.id) return;
    handledCompletion.current = latestListJob.id;
    void (async () => {
      if (latestListJob.status === "completed" || latestListJob.status === "cancelled") {
        const cloud = await syncChapterListDraftToCloud(studio.data?.cloudSync.remoteProjectId);
        setNotice(`${latestListJob.status === "completed"
          ? (latestListJob.rollbackAvailable ? "AI đã cập nhật Draft danh sách chương. Có thể bấm Hoàn tác AI nếu kết quả không đúng." : latestListJob.message)
          : latestListJob.message} ${localSaveOutcomeMessage(cloud, t)}`);
        await refetchRegistry();
      } else if (latestListJob.status === "interrupted") {
        setNotice(`AI bị gián đoạn: ${latestListJob.message}. Có thể bấm Khôi phục AI.`);
      } else {
        setNotice(`AI tạo danh sách thất bại: ${latestListJob.error?.message ?? latestListJob.message}`);
      }
    })();
  }, [latestListJob?.id, latestListJob?.status, refetchRegistry, studio.data?.cloudSync.remoteProjectId, t]);

  useEffect(() => {
    setVisibleStart(0);
    setVisibleCount(CHAPTER_PAGE_SIZE);
  }, [browser.chapterQuery, browser.chapterStatus, browser.outlineFilter]);

  useEffect(() => {
    if (!filteredRowEntries.length) {
      if (visibleStart !== 0) setVisibleStart(0);
      return;
    }
    if (visibleStart < filteredRowEntries.length) return;
    setVisibleStart(Math.floor((filteredRowEntries.length - 1) / CHAPTER_PAGE_SIZE) * CHAPTER_PAGE_SIZE);
    setVisibleCount(CHAPTER_PAGE_SIZE);
  }, [filteredRowEntries.length, visibleStart]);

  useEffect(() => {
    if (pendingScrollChapter == null) return;
    const element = document.getElementById(`chapter-row-${pendingScrollChapter}`);
    if (!element) return;
    element.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    setHighlightChapter(pendingScrollChapter);
    setPendingScrollChapter(null);
  }, [filteredRowEntries, pendingScrollChapter, visibleCount, visibleStart]);

  useEffect(() => {
    if (highlightChapter == null) return;
    const timer = window.setTimeout(() => setHighlightChapter(null), 1800);
    return () => window.clearTimeout(timer);
  }, [highlightChapter]);

  const refreshAll = async () => {
    await Promise.all([refetchRegistry(), studio.reload()]);
  };

  const runRegistryAction = async (label: string, action: () => Promise<unknown>, done: string) => {
    setBusy(label);
    setNotice("");
    try {
      const result = await action();
      const sourceRef = result && typeof result === "object" && "path" in result && typeof result.path === "string"
        ? result.path
        : null;
      const cloudOutcome = sourceRef
        ? await syncLocalSaveToCloud(studio.data?.cloudSync.remoteProjectId, [sourceRef])
        : null;
      await refreshAll();
      setNotice(cloudOutcome ? `${done} ${localSaveOutcomeMessage(cloudOutcome, t)}` : done);
    } catch (caught) {
      setNotice(caught instanceof Error ? `Lưu Local thất bại: ${caught.message}` : "Lưu Local thất bại: không ghi được danh sách chương.");
    } finally {
      setBusy("");
    }
  };

  const saveDraft = () => runRegistryAction(
    "save",
    () => chapterRegistryService.saveDraft(projectId, rows),
    "Đã lưu Draft danh sách chương.",
  );

  const createReady = () => runRegistryAction(
    "ready",
    () => chapterRegistryService.createReady(projectId),
    "Đã tạo một bản chốt danh sách chương để đối chiếu.",
  );

  const reloadSource = async () => {
    setBusy("source");
    setNotice("");
    try {
      // Đây là thao tác user chủ động "Nạp từ source": sync index/story-map trước,
      // rồi mới chép source CURRENT vào Draft registry để file chapter card mới xuất hiện ngay.
      await studio.sync();
      const result = await chapterRegistryService.reloadFromSource(projectId);
      const cloudOutcome = await syncLocalSaveToCloud(
        studio.data?.cloudSync.remoteProjectId,
        [result.path],
      );
      await refreshAll();
      const done = result.rowCount > 0
        ? `Đã sync và nạp ${result.rowCount} chapter card từ source CURRENT.`
        : "Source CURRENT chưa có chapter card nào. Structural outline chưa được chapterize thành danh sách chương.";
      setNotice(`${done} ${localSaveOutcomeMessage(cloudOutcome, t)}`);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không nạp được danh sách chương từ source.");
    } finally {
      setBusy("");
    }
  };

  const showRowsFrom = (requestedMode: ChapterRegistryDisplayMode) => {
    if (!view) return;
    const mode = resolveChapterRegistryDisplayMode(view, requestedMode) as ChapterRegistryDisplayMode;
    setDisplayRowsOrigin(mode);
    setRows(chapterRegistryRowsForMode(view, mode));
    setVisibleStart(0);
    setVisibleCount(CHAPTER_PAGE_SIZE);
  };

  const openWriter = async (chapter: number) => {
    if (busy) return;
    setBusy("open-writer");
    setNotice("");
    try {
      const result = await chapterRegistryService.saveDraft(projectId, rows);
      const cloudOutcome = await syncLocalSaveToCloud(
        studio.data?.cloudSync.remoteProjectId,
        [result.path],
      );
      await Promise.all([refetchRegistry(), studio.reload()]);
      setNotice(localSaveOutcomeMessage(cloudOutcome, t));
      if (typeof window !== "undefined") window.sessionStorage.setItem(`novelos:author-chapter:${projectId}`, String(chapter));
      studio.setTab("editor");
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không mở được Soạn thảo chương.");
    } finally {
      setBusy("");
    }
  };

  const generateAi = async () => {
    if (activeJob || jobActionBusy) return;
    if (!studio.aiReady) {
      setFallbackPrompt(buildGptFallbackPrompt({
        projectId,
        task: `Draft or revise the optional chapter list for Chapters ${fromChapter}–${toChapter}. Respect the author’s current direction. Do not treat the list as a gate or as approved canon.`,
        instruction,
      }));
      return;
    }
    setFallbackPrompt("");
    setJobActionBusy("start");
    setNotice("");
    try {
      upsertJob(await aiJobsService.start(projectId, "chapter-list-generate", fromChapter, instruction, toChapter));
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không tạo được AI job.");
      setFallbackPrompt(buildGptFallbackPrompt({
        projectId,
        task: `Draft or revise the optional chapter list for Chapters ${fromChapter}–${toChapter}. Keep it as guidance, not a writing gate.`,
        instruction,
      }));
    } finally {
      setJobActionBusy("");
    }
  };

  const confirmOutlineReview = async () => {
    if (activeJob || jobActionBusy) return;
    setJobActionBusy("confirm-review");
    setNotice("");
    try {
      const result = await storyGraphEditorService.confirmOutlineChapterizationReview(projectId);
      await refreshAll();
      const cloud = await syncLocalStoryGraphToCloud(studio.data?.cloudSync.remoteProjectId);
      setNotice(result.changedNodeIds.length
        ? `Đã xác nhận review ${result.changedNodeIds.length} arc: ${result.changedNodeIds.join(", ")}. ${localSaveOutcomeMessage(cloud, t)}`
        : `Không còn arc nào chờ xác nhận review. ${localSaveOutcomeMessage(cloud, t)}`);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không xác nhận được trạng thái review dàn ý.");
    } finally {
      setJobActionBusy("");
    }
  };

  const cancelAi = async () => {
    if (!activeJob || jobActionBusy) return;
    setJobActionBusy("cancel");
    setNotice("");
    try {
      const job = await aiJobsService.cancel(projectId, activeJob.id);
      upsertJob(job);
      const cloud = await syncChapterListDraftToCloud(studio.data?.cloudSync.remoteProjectId);
      await Promise.all([refreshAll(), refreshJobs()]);
      setNotice(`${job.message} ${localSaveOutcomeMessage(cloud, t)}`);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không hủy được AI tạo danh sách.");
    } finally {
      setJobActionBusy("");
    }
  };

  const rollbackAi = async () => {
    if (!latestListJob?.rollbackAvailable || latestListJob.status !== "completed" || jobActionBusy) return;
    if (!confirm(`Hoàn tác AI sẽ khôi phục Chương ${latestListJob.chapter}-${latestListJob.toChapter ?? latestListJob.chapter} về trạng thái trước khi AI chạy. Tiếp tục?`)) return;
    setJobActionBusy("rollback");
    setNotice("");
    try {
      const job = await aiJobsService.rollbackChapterList(projectId, latestListJob.id);
      upsertJob(job);
      const cloud = await syncChapterListDraftToCloud(studio.data?.cloudSync.remoteProjectId);
      await Promise.all([refreshAll(), refreshJobs()]);
      setNotice(`${job.message} ${localSaveOutcomeMessage(cloud, t)}`);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không hoàn tác được danh sách chương.");
    } finally {
      setJobActionBusy("");
    }
  };

  const recoverAi = async () => {
    if (!recoverableListJob || jobActionBusy || activeJob) return;
    setJobActionBusy("recover");
    setNotice("");
    try {
      const job = await aiJobsService.recover(projectId, recoverableListJob.id);
      upsertJob(job);
      const cloud = await syncChapterListDraftToCloud(studio.data?.cloudSync.remoteProjectId);
      await refreshJobs();
      setNotice(`Đã tạo attempt mới từ job ${recoverableListJob.id}. ${localSaveOutcomeMessage(cloud, t)}`);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không khôi phục được AI tạo danh sách.");
    } finally {
      setJobActionBusy("");
    }
  };

  const updateRow = (index: number, patch: Partial<ChapterRegistryRow>) => {
    setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row));
  };

  const removeRow = (index: number) => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index));
  const addRow = () => setRows((current) => [...current, emptyChapterRow((current.at(-1)?.chapter ?? 0) + 1)]);

  const collapseRowWhenFocusLeaves = (event: FocusEvent<HTMLDivElement>, index: number) => {
    const nextFocus = event.relatedTarget;
    if (nextFocus instanceof Node && event.currentTarget.contains(nextFocus)) return;
    setExpandedRowIndex((current) => current === index ? null : current);
  };

  const jumpToChapter = () => {
    const chapter = Math.max(1, Math.trunc(Number(goToChapter) || 1));
    let index = filteredRowEntries.findIndex(({ row }) => row.chapter === chapter);
    if (index < 0) {
      const rawIndex = rows.findIndex((row) => row.chapter === chapter);
      if (rawIndex < 0) {
        setNotice(`Không tìm thấy Chương ${chapter} trong Draft danh sách chương.`);
        return;
      }
      browser.setChapterQuery("");
      browser.setChapterStatus("all");
      browser.setOutlineFilter("all");
      index = rawIndex;
    }
    if (index < visibleStart || index >= visibleEnd) {
      setVisibleStart(Math.floor(index / CHAPTER_PAGE_SIZE) * CHAPTER_PAGE_SIZE);
      setVisibleCount(CHAPTER_PAGE_SIZE);
    }
    browser.setDisplayMode("list");
    setGoToChapter(chapter);
    setPendingScrollChapter(chapter);
  };

  const loadPrevious = () => {
    const amount = Math.min(CHAPTER_PAGE_SIZE, visibleStart);
    setVisibleStart((current) => current - amount); setVisibleCount((current) => current + amount);
  };

  const loadMore = () => setVisibleCount((current) => Math.min(filteredRowEntries.length - visibleStart, current + CHAPTER_PAGE_SIZE));

  return {
    projectId, view, rows, displayRowsOrigin, busy, notice, fallbackPrompt, setFallbackPrompt, aiReady: studio.aiReady,
    fromChapter, setFromChapter, toChapter, setToChapter, instruction, setInstruction,
    visibleStart, visibleEnd, visibleRows, hasMoreBefore, hasMoreAfter,
    goToChapter, setGoToChapter, highlightChapter, expandedRowIndex, setExpandedRowIndex,
    activeJob, latestListJob, recoverableListJob, jobActionBusy, outlineChapterizationPlan,
    browser,
    saveDraft, createReady, reloadSource, showRowsFrom, openWriter,
    generateAi, confirmOutlineReview, cancelAi, rollbackAi, recoverAi,
    updateRow, removeRow, addRow, collapseRowWhenFocusLeaves,
    jumpToChapter, loadPrevious, loadMore,
  };
}
export type ChapterListController = ReturnType<typeof useChapterListController>;
