import { useState } from "react";
import { aiCredentialsService } from "@/modules/authoring/services/ai-credentials.service";
import { useAiProviderSettings } from "@/modules/authoring/presentation/hooks/useAiProviderSettings";
import { studioService } from "@/modules/studio/services/studio.service";
import { analyticsClient } from "@/modules/analytics/services/analytics.service";
import { buildGptFallbackPrompt } from "@/modules/studio/domain/gpt-fallback-prompt.mjs";
import { localSaveOutcomeMessage, syncAiGeneratedLocalSaveToCloud } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

const TIMELINE_PATHS = [
  ".novelos/state/timeline/timeline.json",
  ".novelos/state/timeline/chapter-state-timeline.json",
  ".novelos/state/timeline/chapter-projection-corrections.json",
];

export function useTimelineSync(projectId: string, reload: () => Promise<unknown>, options: { aiReady?: boolean; remoteProjectId?: string | null } = {}) {
  const settings = useAiProviderSettings(projectId);
  const { aiReady = true, remoteProjectId } = options;
  const { t } = useUiLanguage();
  const [syncing, setSyncing] = useState(false);
  const [notice, setNotice] = useState("");
  const [fallbackPrompt, setFallbackPrompt] = useState("");
  async function syncNow() {
    if (!aiReady) {
      setNotice("");
      setFallbackPrompt(buildGptFallbackPrompt({
        projectId,
        task: "Update the project's derived timeline from the latest manuscript. Return a concise JSON timeline proposal and clearly mark it as derived data awaiting author review; do not alter canon.",
      }));
      return;
    }
    const startedAt = performance.now();
    setSyncing(true);
    setNotice("");
    setFallbackPrompt("");
    analyticsClient.track("timeline_sync_started", {
      projectId,
      properties: {},
    });
    try {
      const provider = settings.view?.defaultProvider ?? "ollama";
      const apiKey = provider === "ollama" ? "" : aiCredentialsService.apiKey(projectId, provider);
      await studioService.syncTimeline(projectId, { provider, apiKey });
      const cloud = await syncAiGeneratedLocalSaveToCloud(remoteProjectId, TIMELINE_PATHS);
      await reload();
      analyticsClient.track("timeline_sync_completed", {
        projectId,
        properties: { duration_ms: Math.round(performance.now() - startedAt) },
      });
      setNotice(`Đã sync timeline theo chính văn mới nhất. ${localSaveOutcomeMessage(cloud, t)}`);
    } catch (caught) {
      analyticsClient.track("timeline_sync_failed", {
        projectId,
        properties: {
          duration_ms: Math.round(performance.now() - startedAt),
          failure_category: "source_sync_error",
          recoverable: true,
        },
      });
      setNotice(caught instanceof Error ? caught.message : "Sync timeline thất bại.");
    } finally {
      setSyncing(false);
    }
  }
  return { syncing, notice, fallbackPrompt, setFallbackPrompt, syncNow };
}
