import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { buildCloudRecordEdit, buildLocalRecordEdit, editableCloudRecordContent, shouldPersistCloudRecordEdit } from "@/modules/cloud-workspace/domain/cloud-record-edit.mjs";
import { cloudWorkspaceQueryKeys } from "@/modules/cloud-workspace/queries/cloud-workspace.queries";
import { cloudWorkspaceService } from "@/modules/cloud-workspace/services/cloud-workspace.service";
import { storyPublicationApi } from "@/modules/publishing/api/story-publication.api";
import type { CloudSnapshot, WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { CloudApiError, isCloudSyncConflict } from "@/modules/workspace-sync/domain/cloud-api-error";
import { workspaceSyncQueryKeys } from "@/modules/workspace-sync/queries/workspace-sync.queries";
import { workspaceConnectionService } from "@/modules/workspace-sync/services/workspace-connection.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";

export type LibraryRecordKind = "IDEA" | "MOTIF";

export function useCloudWorkspaceRecordSave(input: {
  projectId: string;
  tab: StudioTab;
  userId: string | null;
  dataSource: "local" | "cloud";
  selected: WorkspaceSyncRecord | null;
  draft: string;
  setDraft: (draft: string) => void;
  activeLocalWorkspace: Parameters<typeof workspaceConnectionService.writeLocalRecord>[0] | null;
  setLocalRecords: (records: WorkspaceSyncRecord[]) => void;
  refreshSnapshot: () => Promise<{ data?: CloudSnapshot; error?: unknown }>;
  refreshAfterMutation?: (record: WorkspaceSyncRecord, action: "save" | "create" | "delete") => Promise<void>;
  readLatestRecord?: (record: WorkspaceSyncRecord) => Promise<WorkspaceSyncRecord | null>;
}) {
  const { t } = useUiLanguage();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [commitWarning, setCommitWarning] = useState("");
  const [notice, setNotice] = useState("");
  const [conflict, setConflict] = useState<{ latest: WorkspaceSyncRecord | null } | null>(null);

  useEffect(() => {
    setConflict(null);
  }, [input.selected?.syncId]);

  async function refreshAfterCloudWrite(
    record: WorkspaceSyncRecord, action: "save" | "create" | "delete",
  ): Promise<string | null> {
    try {
      if (input.refreshAfterMutation) {
        await input.refreshAfterMutation(record, action);
      } else {
        // Graph and Publishing still need their full active projection.
        const response = await input.refreshSnapshot();
        if (response.error) throw response.error;
        const userId = input.userId ?? "signed-out";
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: cloudWorkspaceQueryKeys.storyGraph(userId, input.projectId),
            refetchType: "active",
          }),
          queryClient.invalidateQueries({
            queryKey: ["cloud-workspace", "chapter-timeline", userId, input.projectId],
            refetchType: "active",
          }),
        ]);
      }
      const userId = input.userId ?? "signed-out";
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: workspaceSyncQueryKeys.cloudWorkspaces(userId),
          refetchType: "none",
        }),
        queryClient.invalidateQueries({
          queryKey: cloudWorkspaceQueryKeys.snapshot(userId, input.projectId),
          refetchType: "none",
        }),
      ]);
      return null;
    } catch (cause) {
      return cause instanceof Error ? cause.message : String(cause);
    }
  }

  function showRefreshWarning(error: string | null) {
    if (!error) return;
    setCommitWarning((current) => [current, t(
      `Dữ liệu đã được ghi lên Cloud, nhưng giao diện chưa làm mới: ${error}. Hãy tải lại khi thuận tiện.`,
      `The data was persisted to Cloud but the view did not refresh: ${error}. Reload when convenient.`,
    )].filter(Boolean).join(" "));
  }

  async function save(
    options: {
      upgradeVersion?: boolean;
      contentJsonOverride?: Record<string, unknown>;
      startAuthorWorking?: boolean;
    } = {},
    conflictBase?: WorkspaceSyncRecord,
  ) {
    const { draft, dataSource, activeLocalWorkspace } = input;
    const selected = conflictBase ?? input.selected;
    if (!selected || !shouldPersistCloudRecordEdit(selected, draft, options)) return;
    setSaving(true);
    setSaveError("");
    setCommitWarning("");
    setNotice("");
    try {
      if (dataSource === "local") {
        if (options.upgradeVersion || options.startAuthorWorking) {
          throw new Error(t(
            "Nâng version Cloud chỉ khả dụng khi đang dùng nguồn Cloud.",
            "Cloud version upgrade is available only while using the Cloud source.",
          ));
        }
        if (!activeLocalWorkspace) throw new Error("LOCAL_WORKSPACE_REQUIRED");
        const edited = await buildLocalRecordEdit(selected, draft);
        try {
          await workspaceConnectionService.writeLocalRecord(
            activeLocalWorkspace,
            edited,
            selected.localPath ?? selected.sourceRef,
            selected.contentMd,
          );
        } catch (cause) {
          throw new Error(t(
            `Lưu Local thất bại: ${cause instanceof Error ? cause.message : "không ghi được file."}`,
            `Local save failed: ${cause instanceof Error ? cause.message : "could not write the file."}`,
          ));
        }
        const records = await workspaceConnectionService.scanLocalWorkspace(activeLocalWorkspace);
        input.setLocalRecords(await workspaceConnectionService.ensureLocalSyncIds(activeLocalWorkspace, records));
        setNotice(t("Đã lưu Local.", "Saved to Local."));
        return;
      }

      if (options.startAuthorWorking) {
        // RAW is read-only. The author continues in a separate EDIT version; the
        // server selects it as the editor ACTIVE, so the editor unlocks on refresh.
        if (selected.subtype !== "CHAPTER" || selected.versionKind !== "RAW") {
          throw new Error("AUTHOR_EDIT_REQUIRES_CHAPTER_RAW");
        }
        if (!selected.cloudId || !selected.versionId) throw new Error("CHAPTER_RAW_ID_REQUIRED");
        try {
          await storyPublicationApi.createEdit(input.projectId, selected.cloudId, selected.versionId);
        } catch (cause) {
          throw new Error(t(
            `Tạo EDIT thất bại: ${cause instanceof Error ? cause.message : "không tạo được phiên bản."}`,
            `Could not create EDIT: ${cause instanceof Error ? cause.message : "version was not created."}`,
          ));
        }
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["chapter-content-history", input.projectId, selected.cloudId] }),
          queryClient.invalidateQueries({ queryKey: ["chapter-content-version", input.projectId, selected.cloudId] }),
          queryClient.invalidateQueries({ queryKey: ["cloud-record-version-history", input.projectId] }),
        ]);
        const refreshError = await refreshAfterCloudWrite(selected, "save");
        setNotice(t(
          "Đã tạo EDIT mới từ RAW và đặt làm ACTIVE. RAW vẫn được giữ nguyên.",
          "Created a new EDIT from RAW and set it ACTIVE. The RAW is preserved.",
        ));
        showRefreshWarning(refreshError);
        return;
      }
      if (selected.subtype === "CHAPTER" && selected.versionKind === "EDIT") {
        if (!selected.cloudId || !selected.versionId) throw new Error("CHAPTER_EDIT_ID_REQUIRED");
        // The workspace sync endpoint writes legacy WORKING. EDIT must use its
        // dedicated optimistic-locking API, or saving would fork/overwrite the wrong branch.
        const base = await storyPublicationApi.getContentVersion(
          input.projectId, selected.cloudId, selected.versionId,
        );
        if (base.version_kind !== "EDIT" || base.status !== "DRAFT" || !base.updated_at ||
            editableCloudRecordContent({ contentMd: base.content_md }) !== editableCloudRecordContent(selected)) {
          throw new Error(t(
            "Phiên bản EDIT đã thay đổi trên Cloud. Bản nháp vẫn được giữ; hãy so sánh trước khi lưu lại.",
            "The EDIT version changed on Cloud. Your draft is preserved; compare before saving.",
          ));
        }
        await storyPublicationApi.saveEdit(input.projectId, selected.versionId, draft, base.updated_at);
        await queryClient.invalidateQueries({
          queryKey: ["chapter-content-history", input.projectId, selected.cloudId],
          refetchType: "active",
        });
        await queryClient.invalidateQueries({
          queryKey: ["chapter-content-version", input.projectId, selected.cloudId],
          refetchType: "active",
        });
        const refreshError = await refreshAfterCloudWrite(selected, "save");
        setConflict(null);
        setNotice(t("Đã lưu nội dung vào chính phiên bản EDIT.", "Saved to the selected EDIT version."));
        showRefreshWarning(refreshError);
        return;
      }
      // Non-editable chapter copies must never enter legacy sync write paths.
      if (selected.subtype === "CHAPTER" &&
          ["PUBLIC", "APPROVED"].includes(selected.versionKind ?? "")) {
        throw new Error("CHAPTER_SNAPSHOT_READ_ONLY_CREATE_EDIT");
      }
      const edited = await buildCloudRecordEdit(selected, draft, options.contentJsonOverride);
      let commitError: string | null;
      let graphSyncFailed = false;
      try {
        const mutation = await cloudWorkspaceService.saveRecord(input.projectId, edited, {
          upgradeVersion: options.upgradeVersion,
        });
        commitError = mutation.commitError;
        graphSyncFailed = mutation.persisted.outlineGraphSync?.synced === false;
      } catch (cause) {
        if (isCloudSyncConflict(cause)) {
          await captureCloudConflict(selected);
          return;
        }
        throw new Error(t(
          `Lưu Cloud thất bại: ${cause instanceof Error ? cause.message : "không ghi được record."}`,
          `Cloud save failed: ${cause instanceof Error ? cause.message : "could not write the record."}`,
        ));
      }
      const refreshError = await refreshAfterCloudWrite(edited, "save");
      setConflict(null);
      if (commitError) {
        setCommitWarning(t(
          `Nội dung đã được lưu trên Cloud, nhưng chưa xác nhận được cập nhật phiên bản tri thức. Dữ liệu đã lưu; hãy làm mới trạng thái trước khi thử lại. (${commitError})`,
          `The record was saved to Cloud, but the knowledge-version commit was not confirmed. The data is saved; refresh the state before retrying. (${commitError})`,
        ));
      } else {
        setNotice(t("Đã lưu Cloud.", "Saved to Cloud."));
      }
      if (graphSyncFailed) {
        setCommitWarning((current) => [current, t(
          "Dàn ý đã được lưu, nhưng Story Graph chưa đồng bộ. Hệ thống sẽ thử lại khi dàn ý được cập nhật hoặc duyệt; có thể chạy rebuild qua NovelOS.",
          "The outline was saved, but Story Graph is not synchronized. The system will retry when the outline is updated or approved; a rebuild is also available through NovelOS.",
        )].filter(Boolean).join(" "));
      }
      showRefreshWarning(refreshError);
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : t("Lưu thất bại.", "Save failed."));
    } finally {
      setSaving(false);
    }
  }

  async function readLatestRecord(record: WorkspaceSyncRecord) {
    if (input.readLatestRecord) return input.readLatestRecord(record);
    try {
      return await cloudWorkspaceService.recordDetail(
        input.projectId, record.recordType, record.syncId,
        record.versionKind === "RAW" ? "RAW" : "CURRENT",
      );
    } catch (cause) {
      if (cause instanceof CloudApiError && cause.status === 404) return null;
      throw cause;
    }
  }

  async function captureCloudConflict(record: WorkspaceSyncRecord) {
    try {
      const latest = await readLatestRecord(record);
      setConflict({ latest });
      setSaveError(t(
        latest
          ? "Bản ghi Cloud đã được sửa ở nơi khác. Draft của bạn vẫn được giữ; hãy đối chiếu bản active phía dưới trước khi chọn cách xử lý."
          : "Bản ghi Cloud hiện không còn hoạt động. Draft của bạn vẫn được giữ; không thể ghi đè bản ghi đã bị xóa.",
        latest
          ? "This Cloud record changed elsewhere. Your draft is preserved; review the active Cloud content below before choosing how to proceed."
          : "This Cloud record is no longer active. Your draft is preserved; a deleted record cannot be overwritten.",
      ));
    } catch {
      setSaveError(t(
        "Revision Cloud đã thay đổi. Draft của bạn vẫn được giữ, nhưng chưa tải được bản active mới nhất; hãy thử tải lại Cloud trước khi lưu tiếp.",
        "The Cloud revision changed. Your draft is preserved, but the latest active version could not be loaded; refresh Cloud before trying to save again.",
      ));
    }
  }

  async function saveAgainstLatest(contentJsonOverride?: Record<string, unknown>) {
    if (!conflict?.latest) return;
    await save({ contentJsonOverride }, conflict.latest);
  }

  async function loadLatestConflict() {
    if (!conflict?.latest) return;
    const conflictedRecord = conflict.latest;
    setSaving(true);
    setSaveError("");
    try {
      const latest = await readLatestRecord(conflictedRecord);
      if (!latest) {
        setConflict({ latest: null });
        setSaveError(t(
          "Bản ghi không còn active trên Cloud. Draft của bạn vẫn được giữ và chưa bị thay thế.",
          "The record is no longer active in Cloud. Your draft is preserved and was not replaced.",
        ));
        return;
      }
      input.setDraft(editableCloudRecordContent(latest));
      setConflict(null);
      setCommitWarning("");
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : t(
        "Không thể tải lại phiên bản Cloud mới nhất.",
        "Unable to reload the latest Cloud version.",
      ));
    } finally {
      setSaving(false);
    }
  }

  async function deleteRecord() {
    const { selected, dataSource } = input;
    if (!selected) return;
    setSaving(true);
    setSaveError("");
    setCommitWarning("");
    setNotice("");
    try {
      if (dataSource !== "cloud") {
        throw new Error(t(
          "Chỉ có thể xóa trực tiếp bản ghi Cloud khi đang dùng nguồn Cloud.",
          "Records can only be deleted directly from Cloud while using the Cloud source.",
        ));
      }
      const mutation = await cloudWorkspaceService.deleteRecord(input.projectId, selected);
      const refreshError = await refreshAfterCloudWrite(selected, "delete");
      if (mutation.commitError) {
        setCommitWarning(t(
          `Bản ghi đã được xóa khỏi dữ liệu Cloud đang hoạt động, nhưng chưa xác nhận được cập nhật phiên bản tri thức. Hãy làm mới trạng thái trước khi thử lại. (${mutation.commitError})`,
          `The record was removed from active Cloud data, but the knowledge-version commit was not confirmed. Refresh the state before retrying. (${mutation.commitError})`,
        ));
      } else {
        setNotice(t("Đã xóa mềm bản ghi trên Cloud.", "Cloud record moved to the deleted state."));
      }
      showRefreshWarning(refreshError);
    } catch (cause) {
      if (isCloudSyncConflict(cause)) {
        await captureCloudConflict(selected);
        return;
      }
      setSaveError(cause instanceof Error ? cause.message : t("Xóa Cloud thất bại.", "Cloud deletion failed."));
    } finally {
      setSaving(false);
    }
  }

  async function createCloudRecord(
    title: string,
    body: string,
    existingRecords: WorkspaceSyncRecord[],
    kind?: LibraryRecordKind,
  ) {
    if (input.dataSource !== "cloud") {
      setSaveError(t("Chuyển nguồn dữ liệu sang Cloud để tạo bản ghi mới.", "Switch the data source to Cloud to create a record."));
      return null;
    }
    setSaving(true);
    setSaveError("");
    setCommitWarning("");
    setNotice("");
    try {
      // Library lists ideas and motifs together; the chosen kind picks the record path.
      const createTab = input.tab === "library" && kind === "MOTIF" ? "motifs" : input.tab;
      const { record, commitError } = await cloudWorkspaceService.createRecord(input.projectId, createTab, title, body, existingRecords);
      const refreshError = await refreshAfterCloudWrite(record, "create");
      if (commitError) {
        setCommitWarning(t(
          `Bản nháp đã được tạo trên Cloud, nhưng chưa xác nhận được cập nhật phiên bản tri thức. Dữ liệu đã lưu; hãy làm mới trạng thái trước khi thử lại. (${commitError})`,
          `The draft was created on Cloud, but the knowledge-version commit was not confirmed. The data is saved; refresh the state before retrying. (${commitError})`,
        ));
      } else {
        setNotice(t("Đã tạo bản ghi nháp trên Cloud.", "Created a draft record on Cloud."));
      }
      showRefreshWarning(refreshError);
      return record;
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : t("Không tạo được bản ghi Cloud.", "Could not create the Cloud record."));
      return null;
    } finally {
      setSaving(false);
    }
  }

  return {
    saving,
    saveError,
    commitWarning,
    notice,
    conflict,
    setSaveError,
    setNotice,
    save,
    saveAgainstLatest,
    loadLatestConflict,
    deleteRecord,
    createCloudRecord,
  };
}
