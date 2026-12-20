import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import type {
  AiLocalCredentials,
  AiSettingsInput,
  AiSettingsView,
  AuthoringProvider,
  OllamaModelScan,
} from "@/modules/authoring/domain/authoring.types";
import { authoringAiSettingsQuery, authoringQueryKeys } from "@/modules/authoring/queries/authoring.queries";
import { aiCredentialsService } from "@/modules/authoring/services/ai-credentials.service";
import { authoringService } from "@/modules/authoring/services/authoring.service";
import { analyticsClient } from "@/modules/analytics/services/analytics.service";
import { aiCreditsService } from "@/modules/ai-credits/services/ai-credits.service";
import { syncLocalSaveToCloud, localSaveOutcomeMessage } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

const PROVIDER_LABEL: Record<AuthoringProvider, string> = {
  ollama: "Ollama local",
  openai: "GPT / OpenAI",
  anthropic: "Claude / Anthropic",
};

function draftFromView(view: AiSettingsView): AiSettingsInput {
  return {
    defaultProvider: view.defaultProvider,
    ollama: { baseUrl: view.ollama.baseUrl, model: view.ollama.model },
    openai: { model: view.openai.model },
    anthropic: { model: view.anthropic.model },
  };
}

export function useAiProviderSettings(
  projectId: string,
  onSaved?: (next: AiSettingsView) => void | Promise<void>,
  cloudProjectId?: string | null,
  queryEnabled = true,
) {
  const queryClient = useQueryClient();
  const { t } = useUiLanguage();
  const query = useQuery({
    ...authoringAiSettingsQuery(projectId),
    enabled: Boolean(projectId) && queryEnabled,
  });
  const [draft, setDraft] = useState<AiSettingsInput | null>(null);
  const [credentials, setCredentials] = useState<AiLocalCredentials>(() => aiCredentialsService.empty());
  const [cloudConfigured, setCloudConfigured] = useState({ openai: false, anthropic: false });
  const [cloudCredentialStatusLoading, setCloudCredentialStatusLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [ollamaScan, setOllamaScan] = useState<OllamaModelScan | null>(null);

  useEffect(() => {
    let current = true;
    if (!cloudProjectId) {
      setCloudConfigured({ openai: false, anthropic: false });
      setCloudCredentialStatusLoading(false);
      setCredentials(aiCredentialsService.read(projectId));
      return () => { current = false; };
    }
    setCredentials(aiCredentialsService.empty());
    setCloudCredentialStatusLoading(true);
    void aiCreditsService.getProjectCredentialStatus(cloudProjectId)
      .then((status) => { if (current) setCloudConfigured(status.configured); })
      .catch((error) => {
        if (current) setNotice(error instanceof Error ? error.message : "Không đọc được trạng thái API key Cloud.");
      })
      .finally(() => { if (current) setCloudCredentialStatusLoading(false); });
    return () => { current = false; };
  }, [cloudProjectId, projectId]);

  useEffect(() => setDraft(null), [projectId]);
  useEffect(() => {
    if (query.data) setDraft((current) => current ?? draftFromView(query.data));
  }, [projectId, query.data]);

  const providers = useMemo(() => {
    if (!query.data) return [];
    const local = aiCredentialsService.applyProviderState(
      query.data.providers,
      cloudProjectId ? aiCredentialsService.empty() : credentials,
    );
    return cloudProjectId
      ? local.map((row) => row.id === "ollama"
        ? row
        : { ...row, configured: cloudConfigured[row.id], available: cloudConfigured[row.id] })
      : local;
  }, [cloudConfigured, cloudProjectId, credentials, query.data]);

  const canChoose = (provider: AuthoringProvider) => {
    if (provider === "ollama") return true;
    if (cloudProjectId && cloudConfigured[provider]) return true;
    return Boolean(aiCredentialsService.keyFrom(credentials, provider));
  };

  async function refreshOllamaModels() {
    if (!draft) return;
    setBusy("ollama-scan");
    setNotice("");
    try {
      const result = await authoringService.scanOllamaModels(projectId, draft.ollama.baseUrl);
      setOllamaScan(result);
      setNotice(result.available
        ? `Đã quét ${result.models.length} model thực tế từ ${result.baseUrl}.`
        : `Không đọc được model từ ${result.baseUrl}: ${result.error ?? "Ollama chưa sẵn sàng"}`);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không quét được model Ollama.");
    } finally {
      setBusy("");
    }
  }

  async function save() {
    if (!draft) return;
    if (!canChoose(draft.defaultProvider)) {
      setNotice(`Hãy nhập API key cho ${PROVIDER_LABEL[draft.defaultProvider]} trước khi lưu provider này.`);
      return;
    }
    if (cloudCredentialStatusLoading) {
      setNotice("Đang đọc trạng thái API key Cloud. Hãy thử lưu lại sau ít giây.");
      return;
    }
    setBusy("save");
    setNotice("");
    const trackedProvider = draft.defaultProvider === "openai"
      ? "openai_api"
      : draft.defaultProvider === "anthropic"
        ? "claude_api"
        : null;
    if (trackedProvider) {
      analyticsClient.track("ai_provider_setup_started", {
        projectId,
        properties: { provider: trackedProvider, scope: "project" },
      });
    }
    try {
      let next: AiSettingsView;
      try {
        // Project configuration is source data: persist it first so a Cloud
        // credential failure never leaves the runtime half-updated.
        next = await authoringService.saveAiSettings(projectId, draft);
      } catch (cause) {
        throw new Error(t(
          `Lưu Local thất bại: ${cause instanceof Error ? cause.message : "không ghi được cấu hình AI."}`,
          `Local save failed: ${cause instanceof Error ? cause.message : "could not write AI settings."}`,
        ));
      }
      if (cloudProjectId) {
        for (const provider of ["openai", "anthropic"] as const) {
          const apiKey = aiCredentialsService.keyFrom(credentials, provider);
          if (!apiKey) continue;
          try {
            await aiCreditsService.saveProjectCredential(cloudProjectId, provider, apiKey);
          } catch (cause) {
            throw new Error(t(
              `Lưu Cloud thất bại: ${cause instanceof Error ? cause.message : "không lưu được API key."}`,
              `Cloud save failed: ${cause instanceof Error ? cause.message : "could not save the API key."}`,
            ));
          }
          aiCredentialsService.clear(projectId, provider);
          setCloudConfigured((current) => ({ ...current, [provider]: true }));
        }
        setCredentials(aiCredentialsService.empty());
      } else {
        try {
          aiCredentialsService.save(projectId, credentials);
        } catch (cause) {
          throw new Error(t(
            `Lưu Local thất bại: ${cause instanceof Error ? cause.message : "không ghi được credential AI."}`,
            `Local save failed: ${cause instanceof Error ? cause.message : "could not write AI credentials."}`,
          ));
        }
      }
      const cloudOutcome = await syncLocalSaveToCloud(
        cloudProjectId,
        [".novelos/config/novel-os.json"],
      );
      queryClient.setQueryData(authoringQueryKeys.aiSettings(projectId), next);
      setNotice(`${cloudProjectId
        ? t("Đã lưu cấu hình AI và trạng thái API key Cloud.", "Saved AI settings and Cloud API key status.")
        : t("Đã lưu cấu hình AI.", "Saved AI settings.")} ${localSaveOutcomeMessage(cloudOutcome, t)}`);
      if (trackedProvider) {
        analyticsClient.track("ai_provider_setup_completed", {
          projectId,
          properties: { provider: trackedProvider, scope: "project" },
        });
      }
      await onSaved?.(next);
    } catch (caught) {
      if (trackedProvider) {
        analyticsClient.track("ai_provider_setup_failed", {
          projectId,
          properties: {
            provider: trackedProvider,
            scope: "project",
            failure_category: "provider_error",
          },
        });
      }
      setNotice(caught instanceof Error ? caught.message : t("Lưu Local thất bại: không ghi được cấu hình AI.", "Local save failed: could not write AI settings."));
    } finally {
      setBusy("");
    }
  }

  async function test(provider: AuthoringProvider) {
    if (!draft) return;
    const apiKey = provider === "ollama" ? "" : aiCredentialsService.keyFrom(credentials, provider);
    if (provider !== "ollama" && !apiKey && !(cloudProjectId && cloudConfigured[provider])) {
      setNotice("Hãy nhập API key trước khi kiểm tra provider này.");
      return;
    }
    setBusy(provider);
    setNotice("");
    try {
      if (cloudProjectId && provider !== "ollama") {
        const startedAt = performance.now();
        const result = await aiCreditsService.execute({
          apiKey: apiKey || undefined,
          message: "Reply with OK to confirm the provider connection.",
          mode: "byok",
          model: provider === "openai" ? draft.openai.model : draft.anthropic.model,
          platformTermsAccepted: false,
          projectId: cloudProjectId,
          provider,
          requestId: globalThis.crypto?.randomUUID?.() ?? `ai-check-${Date.now()}`,
        });
        setNotice(`${PROVIDER_LABEL[provider]} phản hồi tốt · ${Math.round(performance.now() - startedAt)} ms · ${result.model}`);
        return;
      }
      const result = await authoringService.testProvider(projectId, provider, {
        apiKey: apiKey || undefined,
        model: provider === "ollama" ? draft.ollama.model : provider === "openai" ? draft.openai.model : draft.anthropic.model,
        ...(provider === "ollama" ? { baseUrl: draft.ollama.baseUrl } : {}),
      });
      setNotice(`${PROVIDER_LABEL[provider]} phản hồi tốt · ${result.latencyMs} ms · ${result.model}`);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Kiểm tra AI thất bại.");
    } finally {
      setBusy("");
    }
  }

  function updateCredential(provider: Exclude<AuthoringProvider, "ollama">, apiKey: string) {
    setCredentials((current) => provider === "openai"
      ? { ...current, openaiApiKey: apiKey }
      : { ...current, anthropicApiKey: apiKey });
  }

  async function clearCredential(provider: Exclude<AuthoringProvider, "ollama">) {
    setNotice("");
    if (!cloudProjectId || !cloudConfigured[provider]) {
      aiCredentialsService.clear(projectId, provider);
      updateCredential(provider, "");
      setNotice(cloudProjectId
        ? "Đã xóa bản API key Local đang chờ chuyển lên Cloud."
        : "Đã xóa API key khỏi sessionStorage của Local project.");
      return;
    }
    setBusy(`clear-${provider}`);
    try {
      await aiCreditsService.deleteProjectCredential(cloudProjectId, provider);
      aiCredentialsService.clear(projectId, provider);
      updateCredential(provider, "");
      setCloudConfigured((current) => ({ ...current, [provider]: false }));
      setNotice("Đã xóa API key khỏi Cloud và bản Local của project.");
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không xóa được API key Cloud.");
    } finally {
      setBusy("");
    }
  }

  return {
    query,
    view: query.data ?? null,
    draft,
    setDraft,
    credentials,
    providers,
    ollamaScan,
    cloudProjectId: cloudProjectId ?? null,
    cloudConfigured,
    cloudCredentialStatusLoading,
    canChoose,
    busy,
    notice,
    save,
    test,
    refreshOllamaModels,
    updateCredential,
    clearCredential,
  };
}
