import { Clock3, Files, X } from "lucide-react";
import { createPortal } from "react-dom";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { LoadingView } from "@/shared/presentation/LoadingView";
import { formatUiDate } from "@/shared/i18n/formatters";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { useAuthorDocumentVersionHistory } from "@/modules/authoring/presentation/hooks/useAuthorDocumentVersionHistory";

export function AuthorDocumentVersionPanel({
  remoteProjectId,
  sourceRef,
  onUpgrade,
}: {
  remoteProjectId?: string | null;
  sourceRef: string;
  onUpgrade: () => Promise<void>;
}) {
  const { language, t } = useUiLanguage();
  const versions = useAuthorDocumentVersionHistory({ remoteProjectId, sourceRef });
  const latest = versions.historyQuery.data?.versions.find((row) => row.isActive) ?? null;

  if (!remoteProjectId) return null;

  async function upgrade() {
    await onUpgrade();
    await versions.refresh();
  }

  const drawer = versions.open && typeof document !== "undefined" ? createPortal(
    <div className="fixed inset-0 z-[110]" role="presentation">
      <button
        type="button"
        aria-label={t("Đóng lịch sử version", "Close version history")}
        onClick={() => versions.setOpen(false)}
        className="absolute inset-0 bg-black/70"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="author-document-version-title"
        className="xianxia-sidebar absolute inset-y-0 right-0 flex h-dvh w-full flex-col border-l border-border shadow-2xl sm:w-[min(96vw,60rem)]"
      >
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="editorial-kicker">{t("Lịch sử tài liệu", "Document history")}</div>
            <h2 id="author-document-version-title" className="mt-1 text-lg font-semibold text-foreground">
              {t("Các phiên bản của tài liệu này", "Versions for this document")}
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-5 text-muted-foreground">
              {t("Chọn một phiên bản để xem nội dung. Việc xem phiên bản cũ không thay đổi bản hiện tại.", "Select a version to inspect its contents. Viewing an older version does not change the current version.")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => versions.setOpen(false)}
            aria-label={t("Đóng", "Close")}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-md border border-border text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="grid min-h-0 flex-1 md:grid-cols-[19rem_minmax(0,1fr)]">
          <section className="min-h-0 border-b border-border bg-secondary/20 md:border-b-0 md:border-r">
            <div className="border-b border-border px-4 py-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground sm:px-5">
              {t("Danh sách phiên bản", "Version list")}
            </div>
            <div className="max-h-[38dvh] overflow-y-auto p-3 md:max-h-none md:h-[calc(100dvh-8.5rem)]">
              {versions.historyQuery.isPending || versions.recordQuery.isPending ? (
                <LoadingView className="min-h-32" message={t("Đang tải lịch sử version…", "Loading version history…")} />
              ) : null}
              {versions.historyQuery.error ? (
                <p className="rounded-md border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">
                  {t("Không tải được lịch sử version của tài liệu.", "Unable to load this document's version history.")}
                </p>
              ) : null}
              {!versions.record && !versions.recordQuery.isPending ? (
                <p className="rounded-md border border-dashed border-border p-3 text-sm leading-6 text-muted-foreground">
                  {t("Tài liệu này chưa được đồng bộ lên Cloud nên chưa có version để xem.", "This document has not been synced to Cloud yet, so there is no version history to show.")}
                </p>
              ) : null}
              {versions.historyQuery.data ? (
                <div className="grid gap-2">
                  {versions.historyQuery.data.versions.map((version) => {
                    const selected = versions.selectedVersionId === version.id;
                    return (
                      <button
                        key={version.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => versions.setSelectedVersionId(version.id)}
                        className={`min-h-14 rounded-md border bg-card px-3 py-2.5 text-left transition hover:border-primary/60 ${selected ? "border-primary/70 ring-1 ring-primary/20" : "border-border"}`}
                      >
                        <span className="flex items-center justify-between gap-3">
                          <span className="font-semibold text-foreground">v{version.versionNumber}</span>
                          {version.isActive ? (
                            <span className="rounded-full border border-jade/25 bg-jade/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-jade">
                              {t("Hiện tại", "Current")}
                            </span>
                          ) : null}
                        </span>
                        <span className="mt-1 block line-clamp-2 text-xs leading-5 text-muted-foreground">
                          {version.changeSummary ?? t("Không có ghi chú", "No note")}
                        </span>
                        {!version.isActive ? (
                          <span className="mt-1 block text-[11px] text-muted-foreground/80">
                            {formatUiDate(version.createdAt, language)}
                          </span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </section>

          <section className="min-h-0 overflow-y-auto bg-background">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-background/95 px-4 py-3 backdrop-blur sm:px-6">
              <div>
                <div className="text-xs font-semibold text-foreground">{t("Nội dung phiên bản", "Version content")}</div>
                <div className="mt-0.5 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">{t("Chỉ đọc", "Read-only")}</div>
              </div>
              {versions.snapshotQuery.data ? (
                <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                  <Clock3 className="h-3.5 w-3.5" />v{versions.snapshotQuery.data.version.versionNumber}
                </span>
              ) : null}
            </div>
            {versions.snapshotQuery.isPending ? (
              <LoadingView className="min-h-48" message={t("Đang mở version…", "Opening version…")} />
            ) : null}
            {versions.snapshotQuery.data ? (
              <article className="px-4 py-5 sm:px-6">
                <pre className="whitespace-pre-wrap break-words font-sans text-sm leading-7 text-foreground">
                  {versions.snapshotQuery.data.version.contentMd}
                </pre>
              </article>
            ) : !versions.snapshotQuery.isPending ? (
              <div className="grid min-h-48 place-items-center p-6 text-center text-sm leading-6 text-muted-foreground">
                {t("Chọn một phiên bản trong danh sách để xem nội dung.", "Choose a version from the list to view its contents.")}
              </div>
            ) : null}
          </section>
        </div>
      </aside>
    </div>,
    document.body,
  ) : null;

  return (
    <>
      <div className="flex flex-wrap justify-end gap-2 py-2">
        <ActionButton
          size="sm"
          variant="secondary"
          onClick={() => versions.setOpen(true)}
          icon={<Files className="h-4 w-4" />}
        >
          {latest ? `${t("Version", "Version")} v${latest.versionNumber}` : t("Lịch sử version", "Version history")}
        </ActionButton>
        <ActionButton
          size="sm"
          variant="secondary"
          title={t("Tạo một mốc an toàn mới cho tài liệu này trước khi tiếp tục chỉnh sửa.", "Create a new safe checkpoint for this document before continuing to edit.")}
          onClick={() => void upgrade()}
        >
          {t("Nâng version tài liệu", "Upgrade document version")}
        </ActionButton>
      </div>

      {drawer}
    </>
  );
}
