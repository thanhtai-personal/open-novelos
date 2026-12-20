import { useEffect, useMemo, useState, type FormEvent } from "react";
import { aiCreditsService } from "@/modules/ai-credits/services/ai-credits.service";
import { aiCredentialsService } from "@/modules/authoring/services/ai-credentials.service";
import { useAiProviderSettings } from "@/modules/authoring/presentation/hooks/useAiProviderSettings";
import type { AiLocalCredentials } from "@/modules/authoring/domain/authoring.types";
import { buildAiAssistantTabs } from "@/modules/studio/domain/ai-assistant-tabs.mjs";
import type { AiAssistantTab } from "@/modules/studio/domain/ai-assistant-tabs.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { analyticsClient } from "@/modules/analytics/services/analytics.service";
import {
  readSupportChatHistory,
  writeSupportChatHistory,
} from "@/modules/help-assistant/domain/chat-history.mjs";
import { buildSupportChatRequest } from "@/modules/help-assistant/domain/support-chat-request.mjs";

type ProviderTab = Extract<AiAssistantTab["key"], "openai" | "anthropic">;
export type SupportChatMessage = { role: "user" | "assistant"; text: string };
type ChatLog = Record<ProviderTab, SupportChatMessage[]>;

const emptyChatLog: ChatLog = { openai: [], anthropic: [] };

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "AI_ASSISTANT_REQUEST_FAILED";
}

export function useSupportDrawerAi({
  projectId,
  localProjectId,
  cloudProjectId,
  enabled = true,
}: {
  projectId: string;
  localProjectId?: string | null;
  cloudProjectId?: string | null;
  enabled?: boolean;
}) {
  const { language, t } = useUiLanguage();
  const [active, setActive] = useState<AiAssistantTab["key"]>("guide");
  const settings = useAiProviderSettings(
    localProjectId ?? "",
    undefined,
    null,
    enabled && (active === "openai" || active === "anthropic"),
  );
  const [credentials, setCredentials] = useState<AiLocalCredentials>(() => aiCredentialsService.empty());
  const [cloudConfigured, setCloudConfigured] = useState({ openai: false, anthropic: false });
  const [credentialStatusLoading, setCredentialStatusLoading] = useState(false);
  const [chatLog, setChatLog] = useState<ChatLog>(emptyChatLog);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState("");

  useEffect(() => {
    if (localProjectId && !cloudProjectId) {
      setCredentials(aiCredentialsService.read(localProjectId));
      const syncCredentials = (event: Event) => {
        const detail = (event as CustomEvent<{ projectId?: string }>).detail;
        if (detail?.projectId === localProjectId) {
          setCredentials(aiCredentialsService.read(localProjectId));
        }
      };
      window.addEventListener(aiCredentialsService.changedEvent, syncCredentials);
      return () => window.removeEventListener(aiCredentialsService.changedEvent, syncCredentials);
    }
    setCredentials(aiCredentialsService.empty());
  }, [cloudProjectId, localProjectId]);

  useEffect(() => {
    let current = true;
    if (!cloudProjectId || !enabled || (active !== "openai" && active !== "anthropic")) {
      setCloudConfigured({ openai: false, anthropic: false });
      setCredentialStatusLoading(false);
      return () => { current = false; };
    }
    setCredentialStatusLoading(true);
    void aiCreditsService.getProjectCredentialStatus(cloudProjectId)
      .then((status) => { if (current) setCloudConfigured(status.configured); })
      .catch(() => { if (current) setCloudConfigured({ openai: false, anthropic: false }); })
      .finally(() => { if (current) setCredentialStatusLoading(false); });
    return () => { current = false; };
  }, [active, cloudProjectId, enabled]);

  useEffect(() => {
    if (typeof window === "undefined" || !projectId) {
      setChatLog(emptyChatLog);
      return;
    }
    setChatLog({
      openai: readSupportChatHistory(window.sessionStorage, projectId, "openai"),
      anthropic: readSupportChatHistory(window.sessionStorage, projectId, "anthropic"),
    });
  }, [projectId]);

  const openaiKey = cloudProjectId ? "" : aiCredentialsService.keyFrom(credentials, "openai");
  const anthropicKey = cloudProjectId ? "" : aiCredentialsService.keyFrom(credentials, "anthropic");
  const tabs = useMemo(
    () => buildAiAssistantTabs({ inProject: Boolean(projectId) }),
    [projectId],
  );

  useEffect(() => {
    if (!tabs.some((tab) => tab.key === active)) setActive("guide");
  }, [active, tabs]);

  const activeProvider = active === "openai" || active === "anthropic" ? active : null;
  const currentHistory = activeProvider ? chatLog[activeProvider] : [];
  const providerModel = activeProvider === "openai"
    ? settings.view?.openai.model ?? "gpt-5.6"
    : settings.view?.anthropic.model ?? "claude-sonnet-4-20250514";
  const providerConfigured = activeProvider
    ? cloudProjectId
      ? cloudConfigured[activeProvider]
      : Boolean(activeProvider === "openai" ? openaiKey : anthropicKey)
    : false;

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeProvider || sending) return;
    const prompt = message.trim();
    if (!prompt) return;
    if (credentialStatusLoading) return;
    if (!providerConfigured) {
      setChatError(t(
        "Chưa có API key cho provider này. Hãy thêm key trong Cấu hình AI của project.",
        "This provider has no API key. Add one in this project's AI configuration.",
      ));
      return;
    }

    const apiKey = activeProvider === "openai" ? openaiKey : anthropicKey;
    const previous = chatLog[activeProvider].slice(-10);
    const history = previous
      .map((row) => `${row.role === "user" ? "Người dùng" : "Trợ lý"}: ${row.text}`)
      .join("\n\n")
      .slice(-28_000);
    const startedAt = performance.now();
    const analyticsProvider = activeProvider === "openai" ? "openai_api" : "claude_api";
    setSending(true);
    setChatError("");
    setMessage("");
    analyticsClient.track("ai_task_started", {
      projectId: cloudProjectId ?? projectId,
      properties: {
        provider: analyticsProvider,
        model: providerModel,
        task_type: "brainstorm",
        context_item_count: previous.length,
      },
    });
    try {
      const result = await aiCreditsService.execute(buildSupportChatRequest({
        apiKey,
        cloudProjectId,
        history: history || undefined,
        message: prompt,
        model: providerModel,
        provider: activeProvider,
        requestId: globalThis.crypto?.randomUUID?.() ?? `assistant-${Date.now()}`,
      }));
      analyticsClient.track("ai_task_completed", {
        projectId: cloudProjectId ?? projectId,
        properties: {
          provider: analyticsProvider,
          model: providerModel,
          task_type: "brainstorm",
          context_item_count: previous.length,
          duration_ms: Math.round(performance.now() - startedAt),
        },
      });
      setChatLog((current) => {
        const nextHistory = [
          ...current[activeProvider],
          { role: "user" as const, text: prompt },
          { role: "assistant" as const, text: result.content },
        ].slice(-60);
        if (typeof window !== "undefined") {
          writeSupportChatHistory(window.sessionStorage, projectId, activeProvider, nextHistory);
        }
        return { ...current, [activeProvider]: nextHistory };
      });
    } catch (error) {
      analyticsClient.track("ai_task_failed", {
        projectId: cloudProjectId ?? projectId,
        properties: {
          provider: analyticsProvider,
          model: providerModel,
          task_type: "brainstorm",
          duration_ms: Math.round(performance.now() - startedAt),
          failure_category: "provider_error",
          recoverable: true,
        },
      });
      setChatError(errorMessage(error));
      setMessage(prompt);
    } finally {
      setSending(false);
    }
  }

  return {
    language,
    t,
    tabs,
    active,
    setActive: (next: AiAssistantTab["key"]) => { setActive(next); setChatError(""); },
    activeProvider,
    currentHistory,
    providerModel,
    providerConfigured,
    credentialStatusLoading,
    message,
    setMessage,
    sending,
    chatError,
    sendMessage,
  };
}
