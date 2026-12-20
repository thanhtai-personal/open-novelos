import { useState } from "react";
import type { AuthoringWorkspace } from "@/modules/authoring/domain/authoring.types";
import type { ChapterContentVersionsView } from "@/modules/authoring/domain/content-versions.types";
import { authoringService } from "@/modules/authoring/services/authoring.service";
import { analyticsClient } from "@/modules/analytics/services/analytics.service";
import { syncLocalSaveToCloud, localSaveOutcomeMessage } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export type ChapterSettlementFeedback = {
  chapter: number;
};

export function useChapterVersionActions({
  projectId,
  remoteProjectId,
  workspace,
  content,
  contentVersions,
  saveNow,
  reloadStudio,
  reloadWorkspace,
  reloadContentVersions,
  onOpenVersions,
  onResetComplete,
  onError,
  onSaveNotice,
}: {
  projectId: string;
  remoteProjectId?: string | null;
  workspace: AuthoringWorkspace | null;
  content: string;
  contentVersions: ChapterContentVersionsView | null;
  saveNow: () => Promise<boolean>;
  reloadStudio: () => Promise<unknown>;
  reloadWorkspace: (chapter?: number) => Promise<void>;
  reloadContentVersions: (chapter?: number) => Promise<void>;
  onOpenVersions: () => void;
  onResetComplete: () => void;
  onError: (message: string) => void;
  onSaveNotice?: (message: string) => void;
}) {
  const { t } = useUiLanguage();
  const [publishingReady, setPublishingReady] = useState(false);
  const [resettingRaw, setResettingRaw] = useState(false);
  const [activatingReady, setActivatingReady] = useState(false);
  const [settlementFeedback, setSettlementFeedback] = useState<ChapterSettlementFeedback | null>(null);

  async function publishReadyNow() {
    if (!workspace || !content.trim()) return;
    setPublishingReady(true); onError("");
    try {
      if (!(await saveNow())) throw new Error("Lưu bản thảo thất bại. Hãy thử lại trước khi tiếp tục.");
      const result = await authoringService.publishDraftToReady(projectId, workspace.chapter);
      const cloud = await syncLocalSaveToCloud(remoteProjectId, [result.readyPath]);
      onSaveNotice?.(localSaveOutcomeMessage(cloud, t));
      analyticsClient.track("chapter_ready_created", {
        projectId,
        chapterId: String(workspace.chapter),
        properties: { chapter_number: workspace.chapter },
      });
      await Promise.all([reloadStudio(), reloadContentVersions(workspace.chapter)]);
      onOpenVersions();
    } catch (caught) { onError(caught instanceof Error ? caught.message : "Không tạo được Ready for read."); }
    finally { setPublishingReady(false); }
  }

  async function resetRawNow() {
    if (!workspace || !contentVersions?.raw.length) return;
    if (!confirm("Reset Draft về toàn bộ Raw hiện có? Các chỉnh sửa chưa nằm trong Ready for read sẽ bị thay thế.")) return;
    setResettingRaw(true); onError("");
    try {
      // Chờ mọi autosave trước đó hoàn tất rồi mới reset, tránh request Draft cũ ghi đè Raw vừa dựng lại.
      if (!(await saveNow())) throw new Error("Lưu bản thảo thất bại. Hãy thử lại trước khi tiếp tục.");
      const result = await authoringService.resetDraftFromRaw(projectId, workspace.chapter);
      const sourceRefs = [...(result.removedDraftPaths ?? []), result.draftPath];
      const cloud = await syncLocalSaveToCloud(remoteProjectId, sourceRefs);
      onSaveNotice?.(localSaveOutcomeMessage(cloud, t));
      await Promise.all([reloadStudio(), reloadWorkspace(workspace.chapter)]);
      onResetComplete();
    } catch (caught) { onError(caught instanceof Error ? caught.message : "Reset Draft từ Raw thất bại."); }
    finally { setResettingRaw(false); }
  }

  async function activateLatestReadyNow() {
    if (!workspace || !contentVersions?.ready.length) return;
    const latest = contentVersions.ready[0];
    if (latest.active) return;
    setSettlementFeedback(null);
    setActivatingReady(true); onError("");
    try {
      const result = await authoringService.activateReady(projectId, workspace.chapter, latest.path);
      const cloud = await syncLocalSaveToCloud(remoteProjectId, [result.readyPath]);
      onSaveNotice?.(localSaveOutcomeMessage(cloud, t));
      analyticsClient.track("chapter_settled", {
        projectId,
        chapterId: String(workspace.chapter),
        properties: { chapter_number: workspace.chapter },
      });
      await Promise.all([reloadStudio(), reloadContentVersions(workspace.chapter)]);
      setSettlementFeedback({ chapter: workspace.chapter });
    } catch (caught) { onError(caught instanceof Error ? caught.message : "Không đặt được bản Ready làm chương Active."); }
    finally { setActivatingReady(false); }
  }

  return {
    publishingReady,
    resettingRaw,
    activatingReady,
    settlementFeedback,
    clearSettlementFeedback: () => setSettlementFeedback(null),
    publishReadyNow,
    resetRawNow,
    activateLatestReadyNow,
  };
}
