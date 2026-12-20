import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { chapterRegistryQuery, chapterRegistryQueryKeys } from "@/modules/studio/queries/chapter-registry.queries";
import { orderChapterRegistryRows } from "@/modules/studio/domain/chapter-registry-ordering.mjs";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { authoringAiSettingsQuery, authoringQueryKeys, authoringWorkspaceQuery, chapterContentVersionsQuery } from "@/modules/authoring/queries/authoring.queries";
import { authoringWorkspaceIdentity, resolveAuthorChapterSelection, resolveAuthorEditorLoadState } from "@/modules/authoring/queries/authoring-query-policy.mjs";
import { authoringService } from "@/modules/authoring/services/authoring.service";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";
import type { EditorSelection } from "@/modules/authoring/presentation/editor.types";
import type { AuthoringWorkspace } from "@/modules/authoring/domain/authoring.types";
import { useAuthorAiDraftActions } from "@/modules/authoring/presentation/hooks/useAuthorAiDraftActions";
import { useAuthorAiModelSelection } from "@/modules/authoring/presentation/hooks/useAuthorAiModelSelection";
import { useChapterVersionActions } from "@/modules/authoring/presentation/hooks/useChapterVersionActions";
import { useScenePlanEditor } from "@/modules/authoring/presentation/hooks/useScenePlanEditor";
import { analyticsClient } from "@/modules/analytics/services/analytics.service";
import { syncLocalSaveToCloud, type LocalSaveCloudOutcome } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { buildGptFallbackPrompt } from "@/modules/studio/domain/gpt-fallback-prompt.mjs";
import { flushCorrectionExperienceOutbox } from "@/modules/authoring/services/correction-experience-sync.service";
import { markdownEquivalent } from "@/modules/authoring/presentation/utils/rich-markdown";

function countWords(value: string) {
  return value.trim().split(/\s+/u).filter(Boolean).length;
}

function rememberedChapter(projectId: string) {
  if (typeof window === "undefined") return undefined;
  try {
    const value = Number(window.sessionStorage.getItem(`novelos:author-chapter:${projectId}`) ?? 0);
    return value > 0 ? value : undefined;
  } catch {
    return undefined;
  }
}

function rememberChapter(projectId: string, chapter: number) {
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.setItem(`novelos:author-chapter:${projectId}`, String(chapter));
    } catch {
      // Keep the current editor session usable when browser storage is blocked.
    }
  }
}

export function useAuthorEditorController(studio: StudioController) {
  const projectId = studio.data?.project.id ?? "";
  const remoteProjectId = studio.data?.cloudSync.remoteProjectId ?? null;
  const { t } = useUiLanguage();
  const queryClient = useQueryClient();
  const [selectedChapter, setSelectedChapter] = useState<number | undefined>();
  const [restoredProjectId, setRestoredProjectId] = useState("");
  const registryQuery = useQuery(chapterRegistryQuery(projectId));
  const aiSettingsQuery = useQuery(authoringAiSettingsQuery(projectId));

  const chapters = useMemo(
    () => orderChapterRegistryRows(registryQuery.data?.draftRows),
    [registryQuery.data?.draftRows],
  );

  const resolvedChapter = resolveAuthorChapterSelection(selectedChapter, chapters);

  useEffect(() => {
    setSelectedChapter(rememberedChapter(projectId));
    setRestoredProjectId(projectId);
  }, [projectId]);

  useEffect(() => {
    if (!projectId || !remoteProjectId) return;
    void flushCorrectionExperienceOutbox(projectId, remoteProjectId).catch(() => undefined);
  }, [projectId, remoteProjectId]);

  useEffect(() => {
    if (restoredProjectId !== projectId) return;
    if (!resolvedChapter || selectedChapter === resolvedChapter) return;
    setSelectedChapter(resolvedChapter);
  }, [projectId, resolvedChapter, restoredProjectId, selectedChapter]);

  const workspaceQuery = useQuery(authoringWorkspaceQuery(projectId, resolvedChapter));
  const workspace = workspaceQuery.data ?? null;
  const chapter = workspace?.chapter ?? resolvedChapter ?? 0;
  const scenePlan = useScenePlanEditor(projectId, chapter, remoteProjectId);
  const versionsQuery = useQuery(chapterContentVersionsQuery(projectId, chapter));
  const contentVersions = versionsQuery.data ?? null;

  const [content, setContent] = useState("");
  const [savedContent, setSavedContent] = useState("");
  const [selection, setSelection] = useState<EditorSelection>({ start: 0, end: 0, text: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saveNotice, setSaveNotice] = useState<{ message: string; tone: "warning" | "error" } | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [scenePlanFallbackPrompt, setScenePlanFallbackPrompt] = useState("");
  const [versionsOpen, setVersionsOpen] = useState(false);
  const saveInFlight = useRef<Promise<boolean> | null>(null);
  const aiDrawerPresence = useOverlayPresence(aiDrawerOpen);

  function hydrateWorkspace(nextWorkspace: AuthoringWorkspace) {
    setContent(nextWorkspace.content);
    setSavedContent(nextWorkspace.content);
    rememberChapter(projectId, nextWorkspace.chapter);
  }

  const workspaceIdentity = authoringWorkspaceIdentity(projectId, workspace);
  useEffect(() => {
    if (!workspaceIdentity || !workspace) return;
    hydrateWorkspace(workspace);
    analyticsClient.track("chapter_opened", {
      projectId,
      chapterId: String(workspace.chapter),
      properties: { chapter_number: workspace.chapter },
    });
  }, [workspaceIdentity]);

  const queryError = workspaceQuery.error ?? registryQuery.error ?? aiSettingsQuery.error ?? versionsQuery.error;
  const queryErrorMessage = queryError instanceof Error
    ? queryError.message
    : queryError
      ? "Không mở được trình soạn thảo chương."
      : "";
  const visibleError = error || scenePlan.error || queryErrorMessage;
  const loadState = resolveAuthorEditorLoadState({
    registryPending: registryQuery.isPending,
    chapterCount: chapters.length,
    workspacePending: Boolean(resolvedChapter) && workspaceQuery.isPending,
    hasWorkspace: Boolean(workspace),
    hasError: Boolean(workspaceQuery.error ?? registryQuery.error),
  });

  useEffect(() => {
    if (!aiDrawerOpen || typeof window === "undefined") return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setAiDrawerOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [aiDrawerOpen]);

  const { credentials, modelOptions, selectedModelId, setSelectedModelId } = useAuthorAiModelSelection(
    projectId,
    aiSettingsQuery.data ?? null,
  );

  async function generateScenePlanNow(instruction = "") {
    const selected = modelOptions.find((row) => row.id === selectedModelId) ?? modelOptions[0];
    if (!selected || (selected.provider === "ollama" && !studio.aiReady)) {
      setScenePlanFallbackPrompt(buildGptFallbackPrompt({
        projectId,
        task: `Create or revise the optional Scene/Beat plan for Chapter ${chapter}. Keep the author's prose and direction authoritative; this plan is advisory and never a writing gate. Return valid JSON matching the chapter scene-plan schema used by NovelOS.`,
        instruction,
      }));
      return null;
    }
    setScenePlanFallbackPrompt("");
    const apiKey = selected.provider === "openai"
      ? credentials.openaiApiKey
      : selected.provider === "anthropic"
        ? credentials.anthropicApiKey
        : "";
    try {
      return await scenePlan.generateWithAi({
        provider: selected.provider,
        model: selected.model,
        ...(apiKey ? { apiKey } : {}),
        ...(instruction.trim() ? { instruction: instruction.trim() } : {}),
      });
    } catch {
      setScenePlanFallbackPrompt(buildGptFallbackPrompt({
        projectId,
        task: `Create or revise the optional Scene/Beat plan for Chapter ${chapter}. Keep the author's prose and direction authoritative; this plan is advisory and never a writing gate. Return valid JSON matching the chapter scene-plan schema used by NovelOS.`,
        instruction,
      }));
      return null;
    }
  }

  async function reloadWorkspace(nextChapter = workspace?.chapter ?? resolvedChapter) {
    if (!projectId) return;
    if (nextChapter && nextChapter !== resolvedChapter) {
      setSelectedChapter(nextChapter);
      return;
    }
    const result = await workspaceQuery.refetch();
    if (result.data) hydrateWorkspace(result.data);
  }

  async function reloadContentVersions() {
    if (!chapter) return;
    await queryClient.invalidateQueries({ queryKey: authoringQueryKeys.versions(projectId, chapter) });
  }

  async function saveNow(): Promise<boolean> {
    // Normalization-only differences (rich-editor round-trip) are not
    // edits: never save them over the stored manuscript.
    if (!workspace || markdownEquivalent(content, savedContent)) {
      return saveInFlight.current ? await saveInFlight.current : true;
    }
    if (saveInFlight.current && !(await saveInFlight.current)) return false;
    const nextContent = content;
    const wordCountBefore = countWords(savedContent);
    const wordCountAfter = countWords(nextContent);
    const startedAt = performance.now();
    if (wordCountBefore === 0 && wordCountAfter > 0) {
      analyticsClient.track("chapter_draft_started", {
        projectId,
        chapterId: String(workspace.chapter),
        properties: {
          chapter_number: workspace.chapter,
          word_count_before: wordCountBefore,
        },
      });
    }
    setSaving(true);
    setError("");
    setSaveNotice(null);
    const task = authoringService.saveDraft(projectId, workspace.draftPath, nextContent)
      .then(async () => {
        const cloud = await syncLocalSaveToCloud(remoteProjectId, [workspace.draftPath]);
        setSavedContent(nextContent);
        setSaveNotice(cloudSaveNotice(cloud, t));
        analyticsClient.track("chapter_draft_saved", {
          projectId,
          chapterId: String(workspace.chapter),
          properties: {
            chapter_number: workspace.chapter,
            word_count_before: wordCountBefore,
            word_count_after: wordCountAfter,
            duration_ms: Math.round(performance.now() - startedAt),
          },
        });
        return true;
      })
      .catch((cause: unknown) => {
        const detail = cause instanceof Error ? cause.message : "";
        setError(t(
          detail ? "Lưu Local thất bại: " + detail : "Lưu Local thất bại.",
          detail ? "Local save failed: " + detail : "Local save failed.",
        ));
        return false;
      });
    saveInFlight.current = task;
    try {
      return await task;
    } finally {
      if (saveInFlight.current === task) {
        saveInFlight.current = null;
        setSaving(false);
      }
    }
  }

  const ai = useAuthorAiDraftActions({
    projectId,
    remoteProjectId,
    workspace,
    modelOptions,
    selectedModelId,
    credentials,
    content,
    selection,
    setContent,
    setSelection,
    reloadWorkspace,
    setError,
    onSaveNotice: (message, tone) => setSaveNotice({ message, tone }),
    aiReady: studio.aiReady,
  });

  const versions = useChapterVersionActions({
    projectId,
    remoteProjectId,
    workspace,
    content,
    contentVersions,
    saveNow,
    reloadStudio: async () => {
      await studio.reload();
      await queryClient.invalidateQueries({ queryKey: chapterRegistryQueryKeys.view(projectId) });
    },
    reloadWorkspace,
    reloadContentVersions,
    onOpenVersions: () => setVersionsOpen(true),
    onResetComplete: () => {
      setSelection({ start: 0, end: 0, text: "" });
      ai.resetUndo();
    },
    onError: setError,
    onSaveNotice: (message) => setSaveNotice({ message, tone: "warning" }),
  });

  useEffect(() => {
    if (!workspace || versions.resettingRaw || markdownEquivalent(content, savedContent)) return;
    const timer = window.setTimeout(() => void saveNow(), 1200);
    return () => window.clearTimeout(timer);
  }, [content, savedContent, workspace, versions.resettingRaw]);

  async function switchChapter(nextChapter: number) {
    if (!nextChapter || nextChapter === workspace?.chapter) return;
    try {
      if (!(await saveNow())) return;
      setError("");
      setSelectedChapter(nextChapter);
      setSelection({ start: 0, end: 0, text: "" });
      ai.resetUndo();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không mở được chương đã chọn.");
    }
  }

  async function handleVersionsChanged() {
    await Promise.all([studio.reload(), reloadContentVersions()]);
  }

  return {
    projectId,
    workspace,
    chapters,
    content,
    setContent,
    savedContent,
    selection,
    setSelection,
    saving,
    error: visibleError,
    saveNotice,
    setError,
    loadState,
    aiDrawerOpen,
    setAiDrawerOpen,
    aiDrawerPresence,
    versionsOpen,
    setVersionsOpen,
    contentVersions,
    scenePlan,
    scenePlanFallbackPrompt,
    setScenePlanFallbackPrompt,
    wordCount: useMemo(() => countWords(content), [content]),
    hasSelection: selection.end > selection.start && Boolean(selection.text.trim()),
    modelOptions,
    selectedModelId,
    setSelectedModelId,
    generateScenePlanNow,
    ai,
    versions,
    saveNow,
    switchChapter,
    handleVersionsChanged,
  };
}

function cloudSaveNotice(
  outcome: LocalSaveCloudOutcome,
  t: (vietnamese: string, english: string) => string,
) {
  switch (outcome.status) {
    case "SYNCED":
      return null;
    case "UNLINKED":
      return { tone: "warning" as const, message: t("Đã lưu. Cloud chưa kết nối; bạn có thể đồng bộ sau.", "Saved. Cloud is not connected; you can sync later.") };
    case "OFFLINE":
      return { tone: "warning" as const, message: t("Đã lưu. Không có kết nối mạng; thay đổi đang chờ đồng bộ.", "Saved. You are offline; this change is waiting to sync.") };
    case "SIGNED_OUT":
      return { tone: "warning" as const, message: t("Đã lưu. Hãy đăng nhập Cloud để đồng bộ thay đổi sau.", "Saved. Sign in to Cloud to sync this change later.") };
    case "LOCAL_UNAVAILABLE":
      return { tone: "warning" as const, message: t("Đã lưu. Chưa mở được Local Workspace đã kết nối trong trình duyệt; hãy mở lại workspace để đồng bộ.", "Saved. The linked Local Workspace is not open in this browser; reopen it to sync.") };
    case "NOT_SYNCABLE":
      return { tone: "warning" as const, message: t("Đã lưu. Chưa thể tự đồng bộ tệp này lên Cloud; bạn có thể xử lý trong Source & Sync.", "Saved. This file could not be synced automatically; manage it in Source & Sync.") };
    case "CONFLICT":
      return { tone: "error" as const, message: t("Lưu Cloud thất bại do conflict tại " + outcome.sourceRef + ". Bản thảo đã lưu; hãy xử lý conflict trong Source & Sync.", "Cloud save failed because " + outcome.sourceRef + " has a conflict. The manuscript was saved; resolve it in Source & Sync.") };
    case "FAILED":
      return { tone: "error" as const, message: t("Lưu Cloud thất bại: " + outcome.message + ". Bản thảo đã được lưu; bạn có thể thử Sync lại.", "Cloud save failed: " + outcome.message + ". The manuscript was saved; you can retry Sync.") };
  }
}
