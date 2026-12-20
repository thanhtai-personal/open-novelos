import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { PublishingProgress, PublishingTracker } from "@/modules/publishing/domain/publishing.types";
import { publishingQueryKeys, publishingTrackerQuery } from "@/modules/publishing/queries/publishing.queries";
import { publishingService } from "@/modules/publishing/services/publishing.service";
import { syncLocalSaveToCloud, localSaveOutcomeMessage } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function usePublishingTracker(projectId: string, remoteProjectId?: string | null) {
  const { t } = useUiLanguage();
  const queryClient = useQueryClient();
  const query = useQuery(publishingTrackerQuery(projectId));
  const [drafts, setDrafts] = useState<Record<string, PublishingProgress>>({});
  const [saving, setSaving] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (query.data) setDrafts(Object.fromEntries(query.data.rows.map((row) => [row.platformKey, row])));
  }, [query.dataUpdatedAt]);

  async function save(platformKey: string) {
    const progress = drafts[platformKey];
    if (!progress) return;
    setSaving(platformKey);
    setNotice("");
    try {
      let tracker: PublishingTracker;
      try {
        tracker = await publishingService.update(projectId, progress);
      } catch (cause) {
        throw new Error(t(
          `Lưu Local thất bại: ${cause instanceof Error ? cause.message : "không ghi được tracker."}`,
          `Local save failed: ${cause instanceof Error ? cause.message : "could not write the tracker."}`,
        ));
      }
      queryClient.setQueryData(publishingQueryKeys.tracker(projectId), tracker);
      setDrafts(Object.fromEntries(tracker.rows.map((row) => [row.platformKey, row])));
      const outcome = await syncLocalSaveToCloud(remoteProjectId, [tracker.file]);
      setNotice(localSaveOutcomeMessage(outcome, t));
    } catch (cause) {
      setNotice(cause instanceof Error ? cause.message : t("Lưu thất bại.", "Save failed."));
    } finally {
      setSaving("");
    }
  }

  function update(platformKey: string, patch: Partial<PublishingProgress>) {
    setDrafts((current) => ({
      ...current,
      [platformKey]: { ...current[platformKey], ...patch },
    }));
  }

  return { query, tracker: query.data ?? null, drafts, saving, notice, save, update };
}
