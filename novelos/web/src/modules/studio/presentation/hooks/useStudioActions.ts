import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { AuthoringProvider } from "@/modules/authoring/domain/authoring.types";
import type { FilePreview, ProjectDashboard, RawChapter, StudioSettingsInput } from "@/modules/studio/domain/studio.types";
import type { StudioBusyState, StudioRow, StudioTab } from "@/modules/studio/domain/studio.view-types";
import { chapterRegistryQueryKeys } from "@/modules/studio/queries/chapter-registry.queries";
import { studioService } from "@/modules/studio/services/studio.service";
import { settingsFromDashboard, shortHash } from "@/modules/studio/presentation/utils/studio-formatters";
import { analyticsClient } from "@/modules/analytics/services/analytics.service";
import { syncLocalSaveToCloud, syncAiGeneratedLocalSaveToCloud, localSaveOutcomeMessage } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type UseStudioActionsInput = {
  projectId: string;
  data: ProjectDashboard | null;
  aiProvider: AuthoringProvider;
  aiApiKey: string;
  setTab: (tab: StudioTab) => void;
  reload: () => Promise<ProjectDashboard | null>;
};

function sourceRefsFromActionResult(result: unknown): string[] {
  const payload = result && typeof result === "object" && "data" in result
    ? (result as { data?: unknown }).data
    : result;
  if (!payload || typeof payload !== "object") return [];
  const record = payload as Record<string, unknown>;
  const refs = new Set<string>();
  for (const key of ["file", "proposalFile", "approvedFile", "sourceFile", "outputFile", "draftFile", "readyFile"]) {
    if (typeof record[key] === "string" && record[key].trim()) refs.add(record[key].trim());
  }
  for (const key of ["changedFiles", "files"]) {
    const values = Array.isArray(record[key]) ? record[key] : [];
    for (const value of values) {
      if (typeof value === "string" && value.trim()) refs.add(value.trim());
      else if (value && typeof value === "object" && "path" in value && typeof (value as { path?: unknown }).path === "string") {
        refs.add(String((value as { path: string }).path).trim());
      }
    }
  }
  return [...refs].filter(Boolean);
}

export function useStudioActions({
  projectId,
  data,
  aiProvider,
  aiApiKey,
  setTab,
  reload,
}: UseStudioActionsInput) {
  const queryClient = useQueryClient();
  const { t } = useUiLanguage();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<StudioBusyState>(null);
  const [busyElapsed, setBusyElapsed] = useState(0);
  const [preview, setPreview] = useState<FilePreview | null>(null);
  const [instruction, setInstruction] = useState("");
  const [planInstruction, setPlanInstruction] = useState("");
  const [codexTitle, setCodexTitle] = useState("");
  const [codexPrompt, setCodexPrompt] = useState("");
  const [settingsDraft, setSettingsDraft] = useState<StudioSettingsInput | null>(null);

  useEffect(() => {
    if (data) setSettingsDraft(settingsFromDashboard(data));
  }, [data?.project.id, data?.generatedAt]);

  useEffect(() => {
    if (!busy || typeof window === "undefined") {
      setBusyElapsed(0);
      return;
    }
    const startedAt = Date.now();
    const timer = window.setInterval(() => setBusyElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [busy]);

  const visibleNotice = useMemo(() => {
    if (!busy) return notice;
    const minutes = Math.floor(busyElapsed / 60);
    const seconds = busyElapsed % 60;
    const elapsed = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    const heartbeat = busyElapsed >= 60 ? `vẫn đang xử lý ${elapsed}` : `đang chạy ${elapsed}`;
    return notice ? `${notice} · ${heartbeat}` : heartbeat;
  }, [busy, busyElapsed, notice]);

  const withBusy = useCallback(async <T,>(
    nextBusy: Exclude<StudioBusyState, null>,
    action: () => Promise<T>,
    fallback: string,
  ): Promise<T | null> => {
    setBusy(nextBusy);
    try {
      return await action();
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : fallback);
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const openFile = useCallback(async (file: RawChapter | { path: string }, targetTab?: StudioTab) => {
    if (targetTab) setTab(targetTab);
    setNotice("");
    const next = await withBusy("read", () => studioService.readFile(projectId, file.path), "Không đọc được tệp.");
    if (next) setPreview(next);
  }, [projectId, setTab, withBusy]);

  const sync = useCallback(async () => {
    const startedAt = performance.now();
    setNotice("");
    analyticsClient.track("project_sync_started", {
      projectId,
      properties: {},
    });
    const result = await withBusy("sync", () => studioService.sync(projectId, true), "Đồng bộ thất bại.");
    if (!result) {
      analyticsClient.track("project_sync_failed", {
        projectId,
        properties: {
          duration_ms: Math.round(performance.now() - startedAt),
          failure_category: "source_sync_error",
          recoverable: true,
        },
      });
      return;
    }
    const changed = result.changedFiles?.length ?? 0;
    analyticsClient.track("project_sync_completed", {
      projectId,
      properties: {
        changed_file_count: changed,
        duration_ms: Math.round(performance.now() - startedAt),
      },
    });
    setNotice(`Đã đồng bộ source${changed ? ` · ${changed} tệp thay đổi` : " · không có thay đổi mới"}. Phiên bản tri thức: ${shortHash(result.knowledgeVersion ?? null)}. Timeline/nhân vật không tự sync để tránh tốn token.`);
    await Promise.all([
      reload(),
      queryClient.invalidateQueries({ queryKey: chapterRegistryQueryKeys.view(projectId) }),
    ]);
  }, [projectId, queryClient, reload, withBusy]);

  const createCodexTask = useCallback(async () => {
    if (!codexPrompt.trim()) {
      setNotice("Nhập yêu cầu Codex trước khi tạo tác vụ.");
      return;
    }
    setNotice("");
    const result = await withBusy("codex", () => studioService.createCodexJob(projectId, codexTitle, codexPrompt), "Không tạo được tác vụ Codex.");
    if (!result) return;
    const payload = result.data as StudioRow;
    setNotice(`Đã tạo tác vụ Codex ${String(payload.id ?? "mới")}. Tác vụ chỉ chạy khi bạn bấm Chạy.`);
    setCodexTitle("");
    setCodexPrompt("");
    await reload();
  }, [codexPrompt, codexTitle, projectId, reload, withBusy]);

  const runCodexTask = useCallback(async (jobId: string) => {
    setNotice(`Đang kiểm tra đồng bộ rồi chạy tác vụ Codex ${jobId}...`);
    const result = await withBusy("codex", () => studioService.runCodexJob(projectId, jobId), "Tác vụ Codex thất bại.");
    if (!result) return;
    const payload = result.data as StudioRow;
    setNotice(payload.ok ? `Tác vụ Codex ${jobId} đã hoàn tất.` : `Tác vụ Codex ${jobId} thất bại; xem kết quả lỗi trong tác vụ.`);
    await reload();
  }, [projectId, reload, withBusy]);

  const prepareNextPlan = useCallback(async () => {
    if (!data) return;
    const chapter = data.story.nextChapter;
    setNotice(`Đang đọc dàn ý/canon và chuẩn bị kế hoạch Chương ${chapter}...`);
    const result = await withBusy("plan", () => studioService.prepareChapterPlan(
      projectId, chapter, planInstruction, { provider: aiProvider, apiKey: aiApiKey || undefined },
    ), "Không chuẩn bị được kế hoạch chương.");
    if (!result) return;
    const payload = result.data as StudioRow;
    const cloud = await withBusy("sync", () => syncActionResult(result, data?.cloudSync.remoteProjectId, t, true), "Đã lưu; đồng bộ Cloud thất bại.")
      ?? t("Đã lưu; đồng bộ Cloud thất bại.", "Saved; Cloud sync failed.");
    setNotice(`Đã tạo kế hoạch đề xuất cho Chương ${String(payload.chapter ?? chapter)}. Review nếu muốn trước khi viết; bạn vẫn có thể tiếp tục freeform. ${cloud}`);
    await reload();
  }, [aiApiKey, aiProvider, data, planInstruction, projectId, reload, t, withBusy]);

  const approveNextPlan = useCallback(async () => {
    if (!data) return;
    const chapter = data.story.nextChapter;
    setNotice(`Đang duyệt kế hoạch Chương ${chapter}...`);
    const result = await withBusy("approve", () => studioService.approveChapterPlan(projectId, chapter), "Không duyệt được kế hoạch chương.");
    if (!result) return;
    const cloud = await withBusy("sync", () => syncActionResult(result, data?.cloudSync.remoteProjectId, t, false), "Đã lưu; đồng bộ Cloud thất bại.")
      ?? t("Đã lưu; đồng bộ Cloud thất bại.", "Saved; Cloud sync failed.");
    setNotice(`Đã duyệt kế hoạch Chương ${chapter}. Bây giờ có thể viết bản thô. ${cloud}`);
    await reload();
  }, [data, projectId, reload, t, withBusy]);

  const writeNext = useCallback(async () => {
    if (!data) return;
    setNotice("NovelOS đang kiểm tra đồng bộ → dựng ngữ cảnh → gọi AI provider → kiểm tra/sửa → đưa nội dung vào trình soạn thảo...");
    const result = await withBusy("write", () => studioService.writeNextChapter(
      projectId, instruction, { provider: aiProvider, apiKey: aiApiKey || undefined },
    ), "AI viết chương thất bại.");
    if (!result) return;
    const payload = result.data as StudioRow;
    const cloud = await withBusy("sync", () => syncActionResult(result, data?.cloudSync.remoteProjectId, t, true), "Đã lưu; đồng bộ Cloud thất bại.")
      ?? t("Đã lưu; đồng bộ Cloud thất bại.", "Saved; Cloud sync failed.");
    setNotice(`Đã tạo Chương ${String(payload.chapter ?? "mới")}: ${String(payload.outputFile ?? "đã lưu bản thô")} · ${String(payload.wordCount ?? "?")} từ. ${cloud}`);
    setInstruction("");
    setPreview(null);
    setTab("editor");
    await reload();
  }, [aiApiKey, aiProvider, data, instruction, projectId, reload, setTab, t, withBusy]);

  const approveNextChapter = useCallback(async () => {
    if (!data) return;
    const chapter = data.story.nextChapter;
    setNotice(`Đang chốt Chương ${chapter}: lưu bản thảo hiện tại → tạo tóm tắt continuity → cập nhật trạng thái câu chuyện...`);
    const result = await withBusy("approve", () => studioService.approveChapter(
      projectId, chapter, { provider: aiProvider, apiKey: aiApiKey || undefined },
    ), "Không chốt được chương.");
    if (!result) return;
    const payload = result.data as StudioRow;
    const cloud = await withBusy("sync", () => syncActionResult(result, data?.cloudSync.remoteProjectId, t, false), "Đã lưu; đồng bộ Cloud thất bại.")
      ?? t("Đã lưu; đồng bộ Cloud thất bại.", "Saved; Cloud sync failed.");
    setNotice(`Đã duyệt và chốt Chương ${String(payload.chapter ?? chapter)}. NovelOS đã chuyển sang chương kế tiếp. ${cloud}`);
    setPreview(null);
    setPlanInstruction("");
    setTab("editor");
    await reload();
  }, [aiApiKey, aiProvider, data, projectId, reload, setTab, t, withBusy]);

  const saveSettings = useCallback(async () => {
    if (!settingsDraft) return;
    setNotice("");
    const result = await withBusy("settings", async () => {
      await studioService.saveSettings(projectId, settingsDraft);
      return syncLocalSaveToCloud(
        data?.cloudSync.remoteProjectId,
        [".novelos/config/novel-os.json"],
      );
    }, "Lưu Local thất bại: không ghi được cài đặt.");
    if (!result) return;
    setNotice(`${t("Đã lưu cài đặt. NovelOS sẽ dùng cấu hình mới từ tác vụ kế tiếp.", "Settings saved. NovelOS will use the updated configuration for the next task.")} ${localSaveOutcomeMessage(result, t)}`);
    await reload();
  }, [data?.cloudSync.remoteProjectId, projectId, reload, settingsDraft, t, withBusy]);


  const testOllama = useCallback(async () => {
    setNotice("");
    const result = await withBusy("ollama", () => studioService.testOllama(projectId), "Không kiểm tra được Ollama.");
    if (!result) return;
    setNotice(result.available
      ? `Ollama hoạt động · ${result.latencyMs ?? "?"} ms · model ${result.model}${result.modelInstalled ? " đã sẵn sàng" : " chưa được cài"}.`
      : `Không kết nối được Ollama tại ${result.baseUrl}: ${result.error ?? "không rõ lỗi"}.`);
    await reload();
  }, [projectId, reload, withBusy]);

  const settingsDirty = useMemo(() => (
    Boolean(data && settingsDraft && JSON.stringify(settingsDraft) !== JSON.stringify(settingsFromDashboard(data)))
  ), [data, settingsDraft]);

  const restoreSettings = useCallback(() => {
    if (data) setSettingsDraft(settingsFromDashboard(data));
  }, [data]);

  return {
    notice: visibleNotice,
    busy,
    preview, setPreview,
    instruction, setInstruction,
    planInstruction, setPlanInstruction,
    codexTitle, setCodexTitle,
    codexPrompt, setCodexPrompt,
    settingsDraft, setSettingsDraft, settingsDirty,
    openFile, sync, createCodexTask, runCodexTask,
    prepareNextPlan, approveNextPlan, writeNext, approveNextChapter,
    saveSettings, testOllama, restoreSettings,
  };
}

async function syncActionResult(
  result: unknown,
  remoteProjectId: string | null | undefined,
  t: (vietnamese: string, english: string) => string,
  aiGenerated = false,
) {
  const sourceRefs = sourceRefsFromActionResult(result);
  if (!sourceRefs.length) {
    return t(
      "Đã lưu; không xác định được file để cập nhật Cloud.",
      "Saved; could not determine which files to update in Cloud.",
    );
  }
  const outcome = aiGenerated
    ? await syncAiGeneratedLocalSaveToCloud(remoteProjectId, sourceRefs)
    : await syncLocalSaveToCloud(remoteProjectId, sourceRefs);
  return localSaveOutcomeMessage(outcome, t);
}
