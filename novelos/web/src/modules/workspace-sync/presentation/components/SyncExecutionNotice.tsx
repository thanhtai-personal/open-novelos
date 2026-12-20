import { useUiLanguage } from "@/shared/i18n/ui-language";
import type { useWorkspaceSyncController } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSyncController";
import { InlineNotice } from "@/shared/presentation/InlineNotice";

type SyncController = ReturnType<typeof useWorkspaceSyncController>;

export function SyncExecutionNotice({ sync }: { sync: SyncController }) {
  const { t } = useUiLanguage();
  const execution = sync.execution;
  if (!execution) return null;

  return (
    <InlineNotice
      show
      tone={
        execution.partial.length || execution.storyGraphError
          ? "warning"
          : "success"
      }
      visibleClassName=""
    >
      {t(
        `Đã xử lý ${execution.completed} thay đổi; ${execution.skipped} bỏ qua; ${execution.conflicts.length} conflict; ${execution.partial.length} partial.`,
        `Processed ${execution.completed} changes; ${execution.skipped} skipped; ${execution.conflicts.length} conflicts; ${execution.partial.length} partial.`,
      )}
      {execution.commitError ? ` ${execution.commitError}` : ""}
      {execution.storyGraphUnchanged
        ? ` ${t("Story graph đã đồng bộ, không có thay đổi.", "Story graph is already up to date.")}`
        : execution.storyGraphSynced
          ? ` ${t("Đã lưu đồ thị truyện hợp nhất lên đám mây.", "Unified story graph saved to Cloud.")}`
          : ""}
      {execution.storyGraphError
        ? ` ${t("Lỗi graph:", "Graph error:")} ${execution.storyGraphError}`
        : ""}
      {execution.failures[0]
        ? ` ${t("Lỗi", "Error")}: ${execution.failures[0].sourceRef} — ${execution.failures[0].message}`
        : ""}
    </InlineNotice>
  );
}
