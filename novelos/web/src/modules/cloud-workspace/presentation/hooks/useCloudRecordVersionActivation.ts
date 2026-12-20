import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { workspaceRecordVersionService } from "@/modules/workspace-sync/services/workspace-record-version.service";
import { cloudWorkspaceQueryKeys } from "@/modules/cloud-workspace/queries/cloud-workspace.queries";
import { workspaceSyncQueryKeys } from "@/modules/workspace-sync/queries/workspace-sync.queries";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function useCloudRecordVersionActivation(
  projectId: string,
  record: WorkspaceSyncRecord | null,
  refresh: () => Promise<unknown>,
  close: () => void,
) {
  const { t } = useUiLanguage();
  const queryClient = useQueryClient();
  const [activating, setActivating] = useState(false);
  const [activateError, setActivateError] = useState("");

  async function fork(versionId: string) {
    if (!record) return;
    setActivating(true);
    setActivateError("");
    try {
      await workspaceRecordVersionService.forkVersionAsWorking(
        projectId,
        record.recordType as "DOCUMENT" | "PROJECT_DATA" | "ENTITY",
        record.syncId,
        versionId,
      );
      await Promise.all([
        refresh(),
        // Fork changes one owner. Do not refetch all projects or unrelated
        // record families and never fetch a full snapshot implicitly.
        queryClient.invalidateQueries({
          queryKey: cloudWorkspaceQueryKeys.all,
          predicate: ({ queryKey }) =>
            queryKey[3] === projectId && (
              (queryKey[1] === "record-pages" && queryKey[4] === record.recordType)
              || (queryKey[1] === "record-detail"
                && queryKey[4] === record.recordType && queryKey[5] === record.syncId)
              || queryKey[1] === "record-index"
              || queryKey[1] === "story-graph"
            ),
          refetchType: "active",
        }),
        queryClient.invalidateQueries({
          queryKey: workspaceSyncQueryKeys.all,
          predicate: ({ queryKey }) => queryKey[1] === "cloud-snapshot"
            && queryKey[3] === projectId,
          refetchType: "none",
        }),
      ]);
      close();
    } catch (cause) {
      setActivateError(cause instanceof Error
        ? cause.message
        : t("Không thể tạo Working từ version đã chọn.", "Unable to create a Working copy from the selected version."));
    } finally {
      setActivating(false);
    }
  }

  return { activating, activateError, clearError: () => setActivateError(""), fork };
}
