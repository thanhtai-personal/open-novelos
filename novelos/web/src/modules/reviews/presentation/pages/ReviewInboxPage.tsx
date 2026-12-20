import { ArrowLeft, CheckCheck, ChevronLeft, ChevronRight, RefreshCcw } from "lucide-react";
import { ReviewDetailPanel } from "@/modules/reviews/presentation/components/ReviewDetailPanel";
import { ReviewInboxList } from "@/modules/reviews/presentation/components/ReviewInboxList";
import { useReviewInbox } from "@/modules/reviews/presentation/hooks/useReviewInbox";
import { EmptyState, Panel } from "@/modules/studio/presentation/components/StudioUi";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { useMobileDetailState } from "@/shared/presentation/hooks/useMobileDetailState";
import { LoadingView } from "@/shared/presentation/LoadingView";
import type { LocalCloudSyncStatus } from "@/modules/workspace-sync/domain/local-cloud-sync-status.mjs";
import { useReviewInboxPagination } from "@/modules/reviews/presentation/hooks/useReviewInboxPagination";

export function ReviewInboxPage({ projectId, initialSelectedId, localSyncStatus, onOpenSync }: { projectId: string | null; initialSelectedId?: string; localSyncStatus?: LocalCloudSyncStatus; localSourceConnected?: boolean; onOpenSync?: () => void }) {
  const { t } = useUiLanguage();
  const review = useReviewInbox(projectId, initialSelectedId);
  const [mobileDetailOpen, setMobileDetailOpen] = useMobileDetailState();
  const { setPage, pagination } = useReviewInboxPagination(review.rows, projectId);
  const staleCount = review.staleCount;
  const approveBulk = () => {
    if (review.busy || !review.bulkEligibleCount || review.refreshing) return;
    if (!window.confirm(t("Duyệt mọi đề xuất còn hợp lệ trong hàng chờ? Các đề xuất đã cũ sẽ được bỏ qua. Việc duyệt không tự xuất bản chương.", "Approve all valid pending proposals? Outdated proposals are skipped. Approval does not publish chapters."))) return;
    void review.approveAllPending();
  };

  return (
    <section className="grid gap-3 pb-24 2xl:pb-0">
      <div className={mobileDetailOpen ? "hidden lg:block" : undefined}>
      <EditorialPageHeader compact eyebrow={t("Hộp duyệt", "Review inbox")} title={t("Duyệt bản thảo", "Manuscript review")} description={review.pendingCount ? t(`${review.pendingCount} đề xuất đang chờ quyết định · ${review.bulkEligibleCount} duyệt được ngay${review.staleCount + review.unsupportedCount ? ` · ${review.staleCount + review.unsupportedCount} cần xem lại trước khi duyệt` : ""}`, `${review.pendingCount} proposals awaiting your decision · ${review.bulkEligibleCount} ready to approve${review.staleCount + review.unsupportedCount ? ` · ${review.staleCount + review.unsupportedCount} need attention first` : ""}`) : t("Không có đề xuất nào đang chờ quyết định", "No proposals awaiting your decision")} actions={<div className="flex flex-wrap gap-2"><button type="button" onClick={approveBulk} disabled={!projectId || review.busy || review.bulkEligibleCount === 0 || review.refreshing} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-jade/30 bg-jade/10 px-3 text-sm text-jade hover:bg-jade/15 disabled:opacity-40"><CheckCheck className={`h-4 w-4 ${review.bulkApproving ? "animate-pulse" : ""}`} />{review.bulkApproving ? t("Đang duyệt...", "Approving...") : `${t("Duyệt tất cả", "Approve all")} (${review.bulkEligibleCount})`}</button><button type="button" onClick={() => void review.actions.refresh()} disabled={!projectId || review.refreshing || review.bulkApproving} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-sm text-foreground hover:border-jade/25 hover:bg-secondary disabled:opacity-40"><RefreshCcw className={`h-4 w-4 ${review.refreshing ? "animate-spin" : ""}`} />{t("Làm mới", "Refresh")}</button></div>} />
      </div>
      {staleCount > 0 && (
        <details className={`rounded-md border border-amber-ink/25 bg-amber-ink/[.06] px-3 ${mobileDetailOpen ? "hidden lg:block" : ""}`}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center text-xs font-medium text-amber-ink">
            {staleCount}/{review.pendingCount} {t("đề xuất đã cũ — bấm để xem lưu ý", "outdated proposals — tap for details")}
          </summary>
          <p role="status" className="pb-3 text-xs leading-5 text-amber-ink">
            {t("Chúng vẫn nằm trong danh sách bên dưới: bấm vào để xem nội dung và phần thay đổi, nhưng nút Duyệt bị khóa tới khi đề xuất được tạo lại trên nền mới (hoặc bạn từ chối tại đó).", "They stay in the list below: open one to read it and see the changes, but Approve stays locked until it is recreated on a fresh base (or you reject it there).")}
          </p>
        </details>
      )}
      {review.bulkProgress && <section role="status" aria-live="polite" className="rounded-md border border-jade/25 bg-card/50 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-semibold text-foreground">{review.bulkApproving ? t("Đang duyệt đề xuất", "Approving proposals") : t("Tiến độ lượt duyệt gần nhất", "Latest approval progress")}</span>
          <span className="font-mono text-foreground">{review.bulkProgress.processed}/{review.bulkProgress.total} · {Math.round(100 * review.bulkProgress.processed / review.bulkProgress.total)}%</span>
        </div>
        <div role="progressbar" aria-label={t("Tiến độ duyệt", "Approval progress")} aria-valuemin={0} aria-valuemax={review.bulkProgress.total} aria-valuenow={review.bulkProgress.processed} className="mt-2 h-2 overflow-hidden rounded-full bg-secondary">
          <div className="h-full rounded-full bg-jade transition-[width] duration-200" style={{ width: `${100 * review.bulkProgress.processed / review.bulkProgress.total}%` }} />
        </div>
        <p className="mt-2 text-xs text-muted-foreground">{t(`Đã duyệt: ${review.bulkProgress.approved} · Bỏ qua lỗi thời: ${review.bulkProgress.skippedStale} · Lỗi: ${review.bulkProgress.failed}`, `Approved: ${review.bulkProgress.approved} · Outdated skipped: ${review.bulkProgress.skippedStale} · Failed: ${review.bulkProgress.failed}`)}</p>
        {review.bulkApproving && review.bulkProgress.currentTitle && <p className="mt-1 truncate text-xs text-muted-foreground">{review.bulkProgress.currentTitle}</p>}
      </section>}
      {review.unsupportedCount > 0 && (
        <details className={`rounded-md border border-amber-ink/25 bg-amber-ink/[.06] px-3 ${mobileDetailOpen ? "hidden lg:block" : ""}`}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center text-xs font-medium text-amber-ink">
            {review.unsupportedCount} {t("đề xuất chưa duyệt được tại đây — bấm để xem lưu ý", "proposals cannot be approved here yet — tap for details")}
          </summary>
          <p role="status" className="pb-3 text-xs leading-5 text-amber-ink">
            {t("Thiếu đích hoặc chưa hỗ trợ. Chúng vẫn hiện trong danh sách để bạn mở xem; duyệt hàng loạt sẽ bỏ qua chúng.", "Missing target or unsupported. They stay visible in the list so you can open and inspect them; bulk approval skips them.")}
          </p>
        </details>
      )}
      {review.bulkResult && <div role="status" className={`rounded-lg border px-4 py-3 text-sm ${review.bulkResult.failed ? "border-amber-ink/30 bg-amber-ink/10 text-amber-ink" : "border-jade/25 bg-jade/5 text-jade"}`}>{t(`Đã duyệt hàng loạt: ${review.bulkResult.approved} đề xuất được duyệt, ${review.bulkResult.skippedStale} đề xuất lỗi thời bị bỏ qua, ${review.bulkResult.failed} lỗi.`, `Bulk approval finished: ${review.bulkResult.approved} approved, ${review.bulkResult.skippedStale} outdated skipped, ${review.bulkResult.failed} failed.`)}{review.bulkResult.firstError ? ` ${review.bulkResult.firstError}` : ""}</div>}
      {review.error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"><span>{review.error}</span><button type="button" onClick={() => void review.actions.refresh()} className="inline-flex min-h-11 items-center rounded-md border border-destructive/30 px-3 font-medium hover:bg-destructive/10">{t("Thử lại", "Retry")}</button></div>}
      {projectId && localSyncStatus?.unsyncedCount ? <section className={`flex-wrap items-center justify-between gap-3 rounded-lg border border-indigo-ink/20 bg-indigo-ink/[.06] px-4 py-3 text-sm ${mobileDetailOpen ? "hidden lg:flex" : "flex"}`}><div className="min-w-0"><p className="font-medium text-indigo-ink">{t(`Bản trên máy có ${localSyncStatus.unsyncedCount} thay đổi chưa đồng bộ.`, `Your local copy has ${localSyncStatus.unsyncedCount} unsynced changes.`)}</p><p className="mt-1 text-xs leading-5 text-muted-foreground">{t("Hãy đồng bộ trước khi quyết định để tránh duyệt trên nền cũ.", "Sync before deciding so you do not approve against an outdated base.")}</p></div>{onOpenSync && <button type="button" onClick={onOpenSync} className="inline-flex min-h-11 shrink-0 items-center rounded-md border border-indigo-ink/25 px-3 text-xs font-medium text-indigo-ink hover:bg-indigo-ink/10">{t("Mở Nguồn và đồng bộ", "Open Source & Sync")}</button>}</section> : null}
      <div className="grid items-start gap-4 lg:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[21rem_minmax(0,1fr)]">
        <Panel title={`${t("Chờ quyết định", "Awaiting decision")} (${review.pendingCount})`} className={`bg-panel ${mobileDetailOpen ? "hidden lg:block" : ""}`}>
          {!projectId ? <EmptyState title={t("Dự án chưa kết nối với đám mây", "Project is not linked to Cloud")} text={t("Đề xuất từ AI được gửi lên đám mây. Hãy kết nối dự án trong mục Nguồn và đồng bộ để mở hộp duyệt.", "AI proposals are stored in Cloud. Link this project to Cloud in Source & Sync to open its review inbox.")} /> : review.loading && !review.rows.length ? <LoadingView size={88} className="min-h-56" message={t("Đang tải danh sách chờ duyệt…", "Loading review inbox…")} /> : <><ReviewInboxList rows={pagination.items} selectedId={review.selectedId} onSelect={(id) => { review.setSelectedId(id); setMobileDetailOpen(true); }} />{pagination.pageCount > 1 && <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground"><span>{t("Trang", "Page")} {pagination.page}/{pagination.pageCount}</span><div className="flex gap-1"><button type="button" aria-label={t("Trang trước", "Previous page")} disabled={pagination.page <= 1} onClick={() => setPage((value) => value - 1)} className="grid h-11 w-11 place-items-center rounded-md border border-border hover:bg-secondary disabled:opacity-35"><ChevronLeft className="h-4 w-4" /></button><button type="button" aria-label={t("Trang sau", "Next page")} disabled={pagination.page >= pagination.pageCount} onClick={() => setPage((value) => value + 1)} className="grid h-11 w-11 place-items-center rounded-md border border-border hover:bg-secondary disabled:opacity-35"><ChevronRight className="h-4 w-4" /></button></div></div>}</>}
        </Panel>
        <div className={mobileDetailOpen ? "block" : "hidden lg:block"}><button type="button" onClick={() => setMobileDetailOpen(false)} className="mb-1 inline-flex min-h-11 items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground lg:hidden"><ArrowLeft className="h-4 w-4" />{t("Danh sách chờ duyệt", "Review list")}</button>{!projectId ? <Panel><EmptyState title={t("Chưa có nguồn đám mây để duyệt", "No Cloud review source")} text={t("Kết nối không gian làm việc trên máy với dự án trên đám mây rồi quay lại hộp duyệt.", "Connect this Local Workspace to its Cloud project, then return to the review inbox.")} /></Panel> : review.loading && !review.detail ? <Panel><LoadingView className="min-h-[32rem]" message={t("Đang tải nội dung chờ duyệt…", "Loading review…")} /></Panel> : review.detail ? <ReviewDetailPanel detail={review.detail} localSource={review.localSource} localSourceLoading={review.localSourceLoading} history={review.history} editContent={review.editContent} reviewNote={review.reviewNote} rejectReason={review.rejectReason} reasonText={review.reasonText} resourceFeedback={review.resourceFeedback} resourceFeedbackExpanded={review.resourceFeedbackExpanded} busy={review.busy} hasContentChange={review.hasContentChange} onEditContent={review.setEditContent} onReviewNote={review.setReviewNote} onRejectReason={review.setRejectReason} onReasonText={review.setReasonText} onResourceFeedback={review.setResourceFeedback} onToggleResourceFeedback={review.toggleResourceFeedback} onSaveEdit={() => void review.actions.saveEdit()} onApprove={() => void review.actions.approve()} onReject={() => void review.actions.reject()} onOpenTechnical={review.requestHistory} /> : <Panel><EmptyState title={t("Chọn một đề xuất", "Select a proposal")} text={t("Chọn một mục bên trái để đọc nội dung đề xuất và quyết định.", "Select an item on the left to read the proposal and decide.")} /></Panel>}</div>
      </div>
    </section>
  );
}
