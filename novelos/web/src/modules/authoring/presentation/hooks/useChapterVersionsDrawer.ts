import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { authoringQueryKeys, chapterContentVersionsQuery } from "@/modules/authoring/queries/authoring.queries";
import { authoringService } from "@/modules/authoring/services/authoring.service";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";
import { analyticsClient } from "@/modules/analytics/services/analytics.service";
import { syncLocalSaveToCloud, localSaveOutcomeMessage } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function useChapterVersionsDrawer({
  projectId,
  remoteProjectId,
  chapter,
  open,
  onReadyCreated,
}: {
  projectId: string;
  remoteProjectId?: string | null;
  chapter: number;
  open: boolean;
  onReadyCreated: () => Promise<void> | void;
}) {
  const { t } = useUiLanguage();
  const queryClient = useQueryClient();
  const query = useQuery({ ...chapterContentVersionsQuery(projectId, chapter), enabled: open && Boolean(projectId && chapter) });
  const [busy, setBusy] = useState<"ready" | "active" | null>(null);
  const [notice, setNotice] = useState("");
  const presence = useOverlayPresence(open);

  useEffect(() => {
    if (open) void query.refetch();
  }, [open]);

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: authoringQueryKeys.versions(projectId, chapter) });
  }

  async function publishReady() {
    setBusy("ready");
    setNotice("");
    try {
      const result = await authoringService.publishDraftToReady(projectId, chapter);
      const cloud = await syncLocalSaveToCloud(remoteProjectId, [result.readyPath]);
      analyticsClient.track("chapter_ready_created", {
        projectId,
        chapterId: String(chapter),
        properties: { chapter_number: chapter },
      });
      setNotice(`Đã tạo Ready for read v${String(result.version).padStart(3, "0")}. ${localSaveOutcomeMessage(cloud, t)}`);
      await onReadyCreated();
      await refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Không tạo được Ready for read.");
    } finally {
      setBusy(null);
    }
  }

  async function activate(readyPath: string) {
    setBusy("active");
    setNotice("");
    try {
      const result = await authoringService.activateReady(projectId, chapter, readyPath);
      const cloud = await syncLocalSaveToCloud(remoteProjectId, [result.readyPath]);
      analyticsClient.track("chapter_settled", {
        projectId,
        chapterId: String(chapter),
        properties: { chapter_number: chapter },
      });
      setNotice(`Đã đặt active và đồng bộ sang ${result.webPath}. ${localSaveOutcomeMessage(cloud, t)}`);
      await onReadyCreated();
      await refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Không đặt active được.");
    } finally {
      setBusy(null);
    }
  }

  return { query, data: query.data ?? null, busy, notice, presence, publishReady, activate };
}
