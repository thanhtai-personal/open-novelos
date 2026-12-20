import { useState } from "react";
import { studioService } from "@/modules/studio/services/studio.service";
import { aiCredentialsService } from "@/modules/authoring/services/ai-credentials.service";
import { useAiProviderSettings } from "@/modules/authoring/presentation/hooks/useAiProviderSettings";
import { buildGptFallbackPrompt } from "@/modules/studio/domain/gpt-fallback-prompt.mjs";
import { localSaveOutcomeMessage, syncAiGeneratedLocalSaveToCloud } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

const CHARACTER_STATE_PATH = ".novelos/state/characters/characters.json";

export function useCanonCharacterSync(projectId: string, reload: () => Promise<unknown>, options: { aiReady?: boolean; remoteProjectId?: string | null } = {}) {
  const settings = useAiProviderSettings(projectId);
  const { aiReady = true, remoteProjectId } = options;
  const { t } = useUiLanguage();
  const [syncingName, setSyncingName] = useState("");
  const [notice, setNotice] = useState("");
  const [fallbackPrompt, setFallbackPrompt] = useState("");
  async function syncOne(name: string) {
    if (!aiReady) {
      setNotice("");
      setFallbackPrompt(buildGptFallbackPrompt({
        projectId,
        task: `Update the derived state of exactly one character, “${name}”, from the approved canon and latest manuscript. Return a reviewable JSON proposal; do not invent events or change canon.`,
      }));
      return;
    }
    setSyncingName(name);
    setNotice("");
    setFallbackPrompt("");
    try {
      const provider = settings.view?.defaultProvider ?? "ollama";
      const apiKey = provider === "ollama" ? "" : aiCredentialsService.apiKey(projectId, provider);
      await studioService.syncCharacter(projectId, name, { provider, apiKey });
      const cloud = await syncAiGeneratedLocalSaveToCloud(remoteProjectId, [CHARACTER_STATE_PATH]);
      await reload();
      setNotice(`Đã sync ${name} theo chính văn mới nhất. ${localSaveOutcomeMessage(cloud, t)}`);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Sync nhân vật thất bại.");
    } finally {
      setSyncingName("");
    }
  }
  return { syncingName, notice, fallbackPrompt, setFallbackPrompt, syncOne };
}
