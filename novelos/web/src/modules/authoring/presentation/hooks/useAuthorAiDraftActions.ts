import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import type {
  AiContextAuditSnapshot,
  AiEditorSuggestion,
  AiLocalCredentials,
  AiModelOption,
  AuthoringWorkspace,
} from "@/modules/authoring/domain/authoring.types";
import { authoringService } from "@/modules/authoring/services/authoring.service";
import { aiCredentialsService } from "@/modules/authoring/services/ai-credentials.service";
import type { EditorSelection } from "@/modules/authoring/presentation/editor.types";
import { analyticsClient } from "@/modules/analytics/services/analytics.service";
import { localSaveOutcomeMessage, syncLocalSaveToCloud } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { buildGptFallbackPrompt } from "@/modules/studio/domain/gpt-fallback-prompt.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { flushCorrectionExperienceOutbox } from "@/modules/authoring/services/correction-experience-sync.service";

function analyticsProvider(provider: AiModelOption["provider"]) {
  if (provider === "openai") return "openai_api" as const;
  if (provider === "anthropic") return "claude_api" as const;
  return null;
}

export function useAuthorAiDraftActions({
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
  onSaveNotice,
  aiReady,
}: {
  projectId: string;
  remoteProjectId?: string | null;
  workspace: AuthoringWorkspace | null;
  modelOptions: AiModelOption[];
  selectedModelId: string;
  credentials: AiLocalCredentials;
  content: string;
  selection: EditorSelection;
  setContent: Dispatch<SetStateAction<string>>;
  setSelection: Dispatch<SetStateAction<EditorSelection>>;
  reloadWorkspace: (chapter?: number) => Promise<void>;
  setError: Dispatch<SetStateAction<string>>;
  onSaveNotice?: (message: string, tone: "warning" | "error") => void;
  aiReady: boolean;
}) {
  const { t, language } = useUiLanguage();
  const [busy, setBusy] = useState(false);
  const [undoContent, setUndoContent] = useState<string | null>(null);
  const [undoRevisionId, setUndoRevisionId] = useState<string | null>(null);
  const [fallbackPrompt, setFallbackPrompt] = useState("");
  const [lastContextAudit, setLastContextAudit] = useState<AiContextAuditSnapshot | null>(null);
  const activeRequestRef = useRef<string | null>(null);

  function prepareFallback(instruction: string, reason?: string) {
    if (!workspace) return;
    setFallbackPrompt(buildGptFallbackPrompt({
      projectId,
      task: `Complete the author's requested writing or revision task for Chapter ${workspace.chapter}. ${reason ?? "Return a paste-ready result or a proposal for author review; do not silently change NovelOS source."}`,
      instruction,
      context: selection.text.trim()
        ? "The author has selected a passage in the editor. Preserve the surrounding prose and change only the requested selection."
        : "Continue from the current chapter prose and narrative cursor when the task asks for more writing.",
    }));
  }

  function resetUndo() {
    setUndoContent(null);
    setUndoRevisionId(null);
  }

  async function ask(message: string, messageIsPreset = false) {
    if (!workspace) return null;
    const requestId = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? `author:${crypto.randomUUID()}`
      : `author:${Date.now()}:${Math.random().toString(36).slice(2, 10)}`;
    activeRequestRef.current = requestId;
    setBusy(true);
    setError("");
    const startedAt = performance.now();
    let trackedProvider: "openai_api" | "claude_api" | null = null;
    let trackedModel = "";
    try {
      const selectedModel = modelOptions.find((row) => row.id === selectedModelId) ?? modelOptions[0];
      if (!selectedModel) {
        prepareFallback(message, "No local AI model is available. Use the GPT Actions project instead.");
        return null;
      }
      if (selectedModel.provider === "ollama" && !aiReady) {
        prepareFallback(message, "The configured Ollama worker is unavailable right now. Use the GPT Actions project instead.");
        return null;
      }
      setFallbackPrompt("");
      trackedProvider = analyticsProvider(selectedModel.provider);
      trackedModel = selectedModel.model;
      if (trackedProvider) {
        analyticsClient.track("ai_task_started", {
          projectId,
          chapterId: String(workspace.chapter),
          properties: {
            provider: trackedProvider,
            model: trackedModel,
            task_type: "write",
          },
        });
      }
      const result = await authoringService.chat({
        projectId,
        requestId,
        provider: selectedModel.provider,
        model: selectedModel.model,
        apiKey: aiCredentialsService.keyFrom(credentials, selectedModel.provider) || undefined,
        chapter: workspace.chapter,
        draftPath: workspace.draftPath,
        content,
        selectionStart: selection.start,
        selectionEnd: selection.end,
        selectedText: selection.text || undefined,
        message,
        messageIsPreset,
        conversationLanguage: language,
      });
      if (result.contextAudit) setLastContextAudit(result.contextAudit);
      if (trackedProvider) {
        analyticsClient.track("ai_task_completed", {
          projectId,
          chapterId: String(workspace.chapter),
          properties: {
            provider: trackedProvider,
            model: trackedModel,
            task_type: "write",
            input_token_count: result.usage?.inputTokens ?? undefined,
            output_token_count: result.usage?.outputTokens ?? undefined,
            duration_ms: Math.round(performance.now() - startedAt),
          },
        });
        if (result.operation !== "none" && result.text) {
          analyticsClient.track("ai_proposal_created", {
            projectId,
            chapterId: String(workspace.chapter),
            properties: {
              provider: trackedProvider,
              task_type: "write",
              proposal_type: result.operation,
            },
          });
        }
      }
      return result;
    } catch (caught) {
      const messageText = caught instanceof Error ? caught.message : String(caught);
      const cancelled = /AI_RUN_CANCELLED|aborted|abort/i.test(messageText);
      if (trackedProvider) {
        analyticsClient.track(cancelled ? "ai_task_cancelled" : "ai_task_failed", {
          projectId,
          chapterId: String(workspace.chapter),
          properties: cancelled
            ? {
                provider: trackedProvider,
                model: trackedModel,
                task_type: "write",
                duration_ms: Math.round(performance.now() - startedAt),
              }
            : {
                provider: trackedProvider,
                model: trackedModel,
                task_type: "write",
                duration_ms: Math.round(performance.now() - startedAt),
                failure_category: "provider_error",
                recoverable: true,
              },
        });
      }
      if (cancelled) return null;
      setError(messageText || "AI không xử lý được yêu cầu.");
      prepareFallback(message, `The local AI request failed with: ${messageText || "an unknown provider error"}. Use GPT Actions to complete the task.`);
      return null;
    } finally {
      if (remoteProjectId) {
        void flushCorrectionExperienceOutbox(projectId, remoteProjectId).catch(() => undefined);
      }
      if (activeRequestRef.current === requestId) {
        activeRequestRef.current = null;
        setBusy(false);
      }
    }
  }

  async function cancel() {
    const requestId = activeRequestRef.current;
    if (!requestId || !projectId) return;
    try {
      await authoringService.cancel(projectId, requestId);
    } catch (caught) {
      const messageText = caught instanceof Error ? caught.message : String(caught);
      if (!/AI_RUN_CANCELLED|aborted|abort/i.test(messageText)) {
        setError(messageText || "Không hủy được tác vụ AI.");
      }
    }
  }

  function apply(suggestion: AiEditorSuggestion) {
    if (!suggestion.text) return;
    const provider = analyticsProvider(suggestion.provider);
    if (provider) {
      analyticsClient.track("ai_proposal_approved", {
        projectId,
        chapterId: workspace ? String(workspace.chapter) : undefined,
        properties: {
          provider,
          task_type: "write",
          proposal_type: suggestion.operation,
        },
      });
    }
    setUndoContent(content);
    setUndoRevisionId(suggestion.revisionId ?? null);
    if (suggestion.operation === "replace_selection" && selection.end > selection.start) {
      setContent((value) => `${value.slice(0, selection.start)}${suggestion.text}${value.slice(selection.end)}`);
      setSelection({ start: selection.start, end: selection.start + suggestion.text.length, text: suggestion.text });
      return;
    }
    if (suggestion.operation === "replace_document") {
      setContent(suggestion.text);
      setSelection({ start: 0, end: 0, text: "" });
      return;
    }
    if (suggestion.operation === "append" || suggestion.operation === "replace_selection") {
      setContent((value) => `${value.trimEnd()}\n\n${suggestion.text.trim()}\n`);
      setSelection({ start: 0, end: 0, text: "" });
    }
  }

  async function undo() {
    if (!workspace || (undoContent == null && !undoRevisionId)) return;
    try {
      if (undoRevisionId) {
        await authoringService.rollbackAiRevision(projectId, workspace.draftPath, undoRevisionId);
        await reloadWorkspace(workspace.chapter);
        const cloud = await syncLocalSaveToCloud(remoteProjectId, [workspace.draftPath]);
        if (cloud.status !== "SYNCED") {
          onSaveNotice?.(
            localSaveOutcomeMessage(cloud, t),
            cloud.status === "FAILED" || cloud.status === "CONFLICT" ? "error" : "warning",
          );
        }
      } else if (undoContent != null) {
        setContent(undoContent);
      }
      setSelection({ start: 0, end: 0, text: "" });
      resetUndo();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Không hoàn tác được thay đổi AI.");
    }
  }

  return {
    busy,
    ask,
    cancel,
    apply,
    undo,
    resetUndo,
    fallbackPrompt,
    setFallbackPrompt,
    lastContextAudit,
    canUndo: undoContent != null || Boolean(undoRevisionId),
  };
}
