import { localSaveOutcomeMessage, syncLocalSaveToCloud } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function useAuthorLocalSaveSync() {
  const { t } = useUiLanguage();

  async function upgradeVersion(remoteProjectId: string | null | undefined, draftPath: string) {
    const outcome = await syncLocalSaveToCloud(remoteProjectId, [draftPath], { upgradeVersion: true });
    return outcome.status === "SYNCED" ? null : localSaveOutcomeMessage(outcome, t);
  }

  return { upgradeVersion };
}
