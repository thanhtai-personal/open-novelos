import { Clock3, Files, Pencil, X } from "lucide-react";
import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { LoadingView } from "@/shared/presentation/LoadingView";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { formatUiDate } from "@/shared/i18n/formatters";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";
import { useCloudRecordVersionHistory } from "@/modules/cloud-workspace/presentation/hooks/useCloudRecordVersionHistory";
import { useCloudRecordVersionActivation } from "@/modules/cloud-workspace/presentation/hooks/useCloudRecordVersionActivation";
import { CloudChapterLifecyclePanel } from "@/modules/publishing/presentation/components/CloudChapterLifecyclePanel";
import { useState } from "react";

export function CloudRecordVersionPanel({
  projectId,
  record,
  canMutateCloud,
  canManageChapter = false,
  disabled = false,
  hasUnsavedChanges = false,
  onUpgrade,
}: {
  projectId: string;
  record: WorkspaceSyncRecord | null;
  canMutateCloud: boolean;
  canManageChapter?: boolean;
  disabled?: boolean;
  hasUnsavedChanges?: boolean;
  onUpgrade: () => Promise<unknown>;
}) {
  const { language, t } = useUiLanguage();
  const [hasUnsavedChapterEdit, setHasUnsavedChapterEdit] = useState(false);
  const versions = useCloudRecordVersionHistory({ projectId, record });
  const activation = useCloudRecordVersionActivation(projectId, record, versions.refresh, () => versions.setOpen(false));
  const latest = versions.historyQuery.data?.versions.find((version) => version.isActive) ?? null;
  const displayedChapterVersion = record?.subtype === "CHAPTER"
    ? versions.historyQuery.data?.versions.find((version) => version.id === record.versionId) ?? null
    : null;
  const displayedChapterVersionNumber = record?.versionNumber ?? displayedChapterVersion?.versionNumber;
  const displayedChapterVersionKind = record?.versionKind ?? displayedChapterVersion?.versionKind;
  const selected = versions.snapshotQuery.data?.version ?? null;
  const canForkVersion = selected?.versionKind === "RELEASE"
    || (record?.subtype === "CHAPTER" && ["RAW", "APPROVED", "PUBLIC"].includes(selected?.versionKind ?? ""));

  if (!record || !versions.recordType) return null;

  function closeChapterPanel() {
    if (hasUnsavedChapterEdit && !window.confirm(t("Bỏ nội dung bản đang sửa chưa lưu?", "Discard unsaved edits?"))) return;
    versions.setOpen(false);
  }

  if (record.subtype === "CHAPTER") return <>
    <div className="flex flex-wrap items-center gap-2">
      {displayedChapterVersionNumber != null && (
        <span role="status" className="hidden min-h-11 items-center justify-center gap-1.5 rounded-md border border-jade/30 bg-jade/10 px-2.5 text-xs font-semibold text-jade sm:inline-flex">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-jade" />
          {t("Đang hiển thị", "Displayed in editor")} · v{displayedChapterVersionNumber}{displayedChapterVersionKind ? ` · ${localizeUiEnum(displayedChapterVersionKind, t)}` : ""}
        </span>
      )}
      <ActionButton size="sm" variant="secondary" className="min-h-11" onClick={() => versions.setOpen(true)} icon={<Files className="h-3.5 w-3.5" />}>
        {t("Phiên bản", "Versions")}
      </ActionButton>
    </div>
    {versions.presence.mounted && <div className="fixed inset-0 z-[88]" aria-hidden={!versions.presence.visible}>
      <button type="button" data-visible={versions.presence.visible} className="novelos-overlay-backdrop absolute inset-0 bg-black/70" aria-label={t("Đóng lịch sử chương", "Close chapter history")} onClick={closeChapterPanel} />
      <aside role="dialog" aria-modal="true" aria-labelledby="cloud-chapter-lifecycle-title" data-visible={versions.presence.visible} className="novelos-drawer-right xianxia-sidebar absolute inset-y-0 right-0 flex w-full min-h-0 flex-col overflow-y-auto overscroll-contain border-l border-border p-3 sm:w-[min(96vw,48rem)] sm:p-4 lg:w-[min(96vw,82rem)] lg:overflow-hidden">
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border pb-3">
          <div><div className="editorial-kicker">{t("Quản lý nội dung chương", "Chapter content")}</div><h2 id="cloud-chapter-lifecycle-title" className="mt-1 text-base font-semibold">{t("Các phiên bản chương", "Chapter versions")}</h2></div>
          <button type="button" onClick={closeChapterPanel} aria-label={t("Đóng", "Close")} className="grid h-11 w-11 shrink-0 place-items-center rounded border border-border"><X className="h-4 w-4" /></button>
        </header>
        {versions.historyQuery.isPending && <LoadingView className="min-h-32" message={t("Đang tìm chương Cloud…", "Finding Cloud chapter…")} />}
        {versions.historyQuery.error && <p role="alert" className="mt-4 text-sm text-destructive">{t("Không tìm thấy lịch sử chương Cloud.", "Cloud chapter history is unavailable.")}</p>}
        {versions.historyQuery.data?.cloudId && <CloudChapterLifecyclePanel projectId={projectId} documentId={versions.historyQuery.data.cloudId} displayedVersionId={record.versionId} canManage={canManageChapter} disabled={disabled || hasUnsavedChanges} onUnsavedChange={setHasUnsavedChapterEdit} inDrawer />}
      </aside>
    </div>}
  </>;

  async function upgrade() {
    if (!canMutateCloud) return;
    await onUpgrade();
    await versions.refresh();
  }

  async function forkSelectedVersion() {
    if (!canMutateCloud || disabled || !selected || selected.isActive || !canForkVersion) return;
    if (hasUnsavedChanges && !window.confirm(t(
      "Bỏ thay đổi chưa lưu và tạo bản làm việc mới từ phiên bản đã chọn?",
      "Discard unsaved changes and create a new working copy from the selected version?",
    ))) return;
    await activation.fork(selected.id);
  }

  function currentBranchLabel(versionId: string) {
    const branchVersionIds = versions.historyQuery.data?.branchVersionIds;
    if (branchVersionIds?.raw === versionId) return t("Bản thô hiện hành", "Current raw draft");
    if (branchVersionIds?.edit === versionId) return t("Bản đang sửa hiện hành", "Current edit");
    if (branchVersionIds?.approved === versionId) return t("Bản đã duyệt hiện hành", "Current approved");
    if (branchVersionIds?.public === versionId) return t("Bản độc giả hiện hành", "Current reader version");
    return null;
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <ActionButton size="sm" variant="secondary" onClick={() => versions.setOpen(true)} icon={<Files className="h-3.5 w-3.5" />}>
          {latest ? `${t("Phiên bản", "Version")} v${latest.versionNumber}` : t("Lịch sử phiên bản", "Version history")}
        </ActionButton>
        {canMutateCloud ? (
          <ActionButton size="sm" variant="secondary" disabled={disabled} onClick={() => void upgrade()} title={t("Chốt nội dung đang dùng thành một bản giữ nguyên, rồi mở bản làm việc tiếp theo.", "Freeze the content in use as a preserved copy, then open the next working copy.")}>
            {t("Tạo phiên bản mới", "Create new version")}
          </ActionButton>
        ) : null}
      </div>
      {versions.presence.mounted ? (
        <div className="fixed inset-0 z-[88]" aria-hidden={!versions.presence.visible}>
          <button type="button" data-visible={versions.presence.visible} className="novelos-overlay-backdrop absolute inset-0 bg-black/70" aria-label={t("Đóng lịch sử phiên bản", "Close version history")} onClick={() => versions.setOpen(false)} />
          <aside role="dialog" aria-modal="true" aria-labelledby="cloud-record-version-title" data-visible={versions.presence.visible} className="novelos-drawer-right xianxia-sidebar absolute inset-y-0 right-0 w-[min(96vw,42rem)] overflow-y-auto border-l border-border p-4">
            <header className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <div className="editorial-kicker">{t("Lịch sử bản ghi", "Record history")}</div>
                <h2 id="cloud-record-version-title" className="mt-1 text-base font-semibold text-foreground">{record.subtype === "CHAPTER" ? t("Bản thô → Bản đang sửa → Bản độc giả", "Raw draft → Edit → Reader version") : t("Bản chốt và bản làm việc", "Releases and working copies")}</h2>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">{!canMutateCloud
                  ? t("Lịch sử trên đám mây hiện chỉ để xem. Chuyển sang bản làm việc trên đám mây để tạo hoặc chọn phiên bản.", "Cloud history is currently read-only. Switch to a working copy on Cloud to create or select a version.")
                  : record.subtype === "CHAPTER"
                    ? t("Tạo phiên bản mới sẽ chốt bản làm việc hiện tại và mở bản làm việc tiếp theo. Chọn một bản cũ để bắt đầu bản làm việc mới từ bản đó; bản thô, bản đã duyệt và bản độc giả vẫn được giữ nguyên.", "Creating a new version finalizes the current working copy and opens the next one. Select an older version to start a new working copy from it; raw, approved, and reader versions remain unchanged.")
                    : t("Lưu sẽ sửa ngay bản làm việc đang dùng, kể cả khi nội dung đã được duyệt. Tạo phiên bản mới sẽ giữ nội dung này thành một bản chốt rồi mở bản làm việc kế tiếp. Muốn viết tiếp từ một bản chốt cũ, hãy mở bản làm việc mới từ bản đó; bản chốt cũ không bị sửa.", "Saving edits the working copy in use, including previously approved content. Creating a new version preserves this content as a frozen copy and opens the next working copy. To continue from an older frozen copy, start a new working copy from it; the frozen copy stays unchanged.")}</p>
              </div>
              <button type="button" onClick={() => versions.setOpen(false)} aria-label={t("Đóng", "Close")} className="grid h-11 w-11 place-items-center rounded border border-border text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
            </header>
            {versions.historyQuery.isPending ? <LoadingView className="min-h-32" message={t("Đang tải lịch sử phiên bản…", "Loading version history…")} /> : null}
            {versions.historyQuery.error ? <p className="mt-4 text-sm text-destructive">{t("Không tải được lịch sử phiên bản.", "Unable to load version history.")}</p> : null}
            {versions.historyQuery.data && versions.historyQuery.data.versions.length === 0 ? (
              <p className="mt-4 text-sm text-muted-foreground">{t("Chưa có phiên bản nào được lưu cho bản ghi này.", "No saved version for this record yet.")}</p>
            ) : versions.historyQuery.data ? (
              <div className="mt-4 grid gap-2">
                {versions.historyQuery.data.versions.map((version) => {
                  const branchLabel = currentBranchLabel(version.id);
                  return (
                    <button
                      key={version.id}
                      type="button"
                      onClick={() => { activation.clearError(); versions.setSelectedVersionId(version.id); }}
                      className={`flex items-center justify-between gap-3 rounded border bg-card px-3 py-2 text-left transition-colors hover:border-primary/60 ${versions.selectedVersionId === version.id ? "border-primary/70" : "border-border"}`}
                    >
                      <span><span className="font-medium text-foreground">v{version.versionNumber}</span><span className={`ml-2 text-[11px] ${["RELEASE", "APPROVED", "PUBLIC"].includes(version.versionKind) ? "text-jade" : "text-muted-foreground"}`}>{localizeUiEnum(version.versionKind, t)}</span><span className="ml-2 text-xs text-muted-foreground">{version.changeSummary ?? t("Không có ghi chú", "No note")}</span></span>
                      <span className={branchLabel || version.isActive ? "text-xs text-jade" : "text-xs text-muted-foreground"}>{branchLabel ?? (version.isActive ? t("Đang dùng", "Active") : formatUiDate(version.createdAt, language))}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
            {versions.snapshotQuery.isPending ? <LoadingView className="min-h-24" message={t("Đang mở phiên bản…", "Opening version…")} /> : null}
            {selected ? (
              <article className="mt-4 rounded border border-border bg-background p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground"><Clock3 className="h-3.5 w-3.5" />v{selected.versionNumber} · {selected.isActive ? t("đang dùng", "in use") : t("chỉ đang xem", "preview only")}</div>
                  {canMutateCloud && canForkVersion && !selected.isActive ? (
                    <ActionButton size="sm" variant="primary" disabled={disabled || activation.activating} loading={activation.activating} onClick={() => void forkSelectedVersion()} icon={<Pencil className="h-4 w-4" />}>
                      {t(`Tiếp tục từ v${selected.versionNumber}`, `Continue from v${selected.versionNumber}`)}
                    </ActionButton>
                  ) : null}
                </div>
                {activation.activateError ? <p className="mt-3 text-sm text-destructive">{activation.activateError}</p> : null}
                <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-7 text-foreground">{selected.contentMd}</pre>
              </article>
            ) : null}
          </aside>
        </div>
      ) : null}
    </>
  );
}
