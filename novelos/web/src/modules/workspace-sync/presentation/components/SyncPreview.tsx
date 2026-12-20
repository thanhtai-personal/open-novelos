import type { ReactNode } from "react";
import { ArrowDownToLine, ArrowUpFromLine, GitCompareArrows, Loader2, Play, ScanSearch, ShieldAlert, X } from "lucide-react";
import { summarizeSyncPlan } from "@/modules/workspace-sync/domain/sync-planner.mjs";
import { selectSyncExecutionItems } from "@/modules/workspace-sync/domain/sync-execution-policy.mjs";
import type { SyncDirection, SyncExecutionProgress, SyncPlan } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useUiLanguage } from "@/shared/i18n/ui-language";

const ACTION_ORDER = [
  "CREATE_CLOUD",
  "DELETE_LOCAL",
  "DELETE_CLOUD",
  "UPDATE_CLOUD",
  "CREATE_LOCAL",
  "UPDATE_LOCAL",
  "CONFLICT",
  "UNCHANGED",
  "SKIP",
] as const;

export function SyncPreview({
  direction,
  plan,
  busy,
  error,
  progress,
  pendingCommitCount,
  onDirection,
  onPreview,
  onForcePreview,
  onCancelForce,
  onSync,
  onRetryCommit,
}: {
  direction: SyncDirection;
  plan: SyncPlan | null;
  busy: boolean;
  error: string;
  progress: SyncExecutionProgress | null;
  pendingCommitCount: number;
  onDirection: (direction: SyncDirection) => void;
  onPreview: () => void;
  onForcePreview: () => void;
  onCancelForce: () => void;
  onSync: () => void;
  onRetryCommit: () => void;
}) {
  const { t } = useUiLanguage();
  const summary = plan ? summarizeSyncPlan(plan) : null;
  const syncItems = plan ? selectSyncExecutionItems(plan.items) : [];
  const forceMode = plan?.force === true;
  const forceDeletes = (plan?.counts.DELETE_CLOUD ?? 0) + (plan?.counts.DELETE_LOCAL ?? 0);
  const forceOverwrites = (plan?.counts.UPDATE_CLOUD ?? 0) + (plan?.counts.UPDATE_LOCAL ?? 0);

  return (
    <section className="border-y border-border/70 py-4">
      <div className="flex items-center gap-2">
        <GitCompareArrows className="h-5 w-5 text-amber-200" />
        <h2 className="font-semibold">{t("Đồng bộ thủ công", "Manual Sync")}</h2>
      </div>
      <details className="mt-1">
        <summary className="cursor-pointer text-sm text-muted-foreground">
          {t("Đồng bộ thường khác đồng bộ cưỡng bức thế nào?", "How does regular sync differ from force sync?")}
        </summary>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {t(
            "Đồng bộ thông thường giữ nguyên các bản ghi ở đầu đích chưa từng được liên kết. Đồng bộ cưỡng bức một chiều dùng đầu nguồn làm bản chuẩn, xóa dữ liệu dư và ghi đè dữ liệu khác ở đầu đích.",
            "Regular sync keeps unlinked target-only records. One-way Force Sync treats the source as authoritative, deleting surplus target data and overwriting differences.",
          )}
        </p>
      </details>

      <div className="mt-4 grid gap-2 md:grid-cols-3">
        <DirectionButton
          active={direction === "LOCAL_TO_CLOUD"}
          label={t("Cục bộ → Đám mây", "Local → Cloud")}
          description={t("Bản cục bộ là nguồn cập nhật", "Local is the update source")}
          icon={<ArrowUpFromLine className="h-4 w-4" />}
          onClick={() => onDirection("LOCAL_TO_CLOUD")}
        />
        <DirectionButton
          active={direction === "CLOUD_TO_LOCAL"}
          label={t("Đám mây → Cục bộ", "Cloud → Local")}
          description={t("Bản đám mây là nguồn cập nhật", "Cloud is the update source")}
          icon={<ArrowDownToLine className="h-4 w-4" />}
          onClick={() => onDirection("CLOUD_TO_LOCAL")}
        />
        <DirectionButton
          active={direction === "BIDIRECTIONAL"}
          label={t("Hai chiều", "Two-way")}
          description={t("Đối chiếu cả hai đầu", "Reconcile both sides")}
          icon={<GitCompareArrows className="h-4 w-4" />}
          onClick={() => onDirection("BIDIRECTIONAL")}
        />
      </div>

      {plan && summary ? (
        <div className="mt-4 flex flex-wrap gap-2 text-sm" aria-label={t("Kết quả xem trước", "Preview result")}>
          <span className="rounded-md border border-jade/30 bg-jade/10 px-3 py-2"><b className="text-jade">{summary.actionable}</b> {t("sẵn sàng cập nhật", "ready to update")}</span>
          <span className="rounded-md border border-amber-ink/35 bg-amber-ink/10 px-3 py-2"><b className="text-amber-ink">{summary.conflicts}</b> {t("xung đột", "conflicts")}</span>
          <span className="rounded-md border border-border px-3 py-2"><b>{summary.unchanged}</b> {t("không đổi", "unchanged")}</span>
        </div>
      ) : null}
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-medium text-foreground">
          {t("Chi tiết kỹ thuật theo loại thay đổi", "Technical detail by change type")}
        </summary>
      {plan && (
        <div className="mt-4 grid grid-cols-2 border-y border-border/70 sm:grid-cols-4 xl:grid-cols-9">
          {ACTION_ORDER.map((action) => {
            const key = action === "UNCHANGED" ? "NOOP" : action;
            const count = plan.counts[key] ?? 0;
            return (
              <div key={action} className="border-b border-r border-border/70 p-3 xl:border-b-0">
                <div className="text-lg font-semibold text-foreground">{count}</div>
                <div className="mt-1 break-words text-[11px] uppercase tracking-wide text-muted-foreground">
                  {syncActionLabel(action, t)}
                </div>
              </div>
            );
          })}
        </div>
      )}
      </details>

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onPreview}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-card/60 disabled:opacity-40"
        >
          <ScanSearch className="h-4 w-4" />
          {t("Xem trước thay đổi", "Preview changes")}
        </button>
        {forceMode ? (
          <>
            <button
              type="button"
              onClick={onCancelForce}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-card/60 disabled:opacity-40"
            >
              <X className="h-4 w-4" />
              {t("Hủy cưỡng bức", "Cancel Force")}
            </button>
            <button
              type="button"
              onClick={onSync}
              disabled={busy || !plan || syncItems.length === 0}
              className="inline-flex items-center gap-2 rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm font-semibold text-destructive transition-colors hover:bg-destructive/20 disabled:opacity-40"
            >
              <ShieldAlert className="h-4 w-4" />
              {t("Xác nhận đồng bộ cưỡng bức", "Confirm Force Sync")}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onSync}
              disabled={busy || !plan || syncItems.length === 0}
              className="inline-flex items-center gap-2 rounded-md border border-jade/40 bg-jade/10 px-3 py-2 text-sm font-medium text-jade disabled:opacity-40"
            >
              <Play className="h-4 w-4" />
              {t("Đồng bộ phần không xung đột", "Sync non-conflicting changes")}
            </button>
            {direction !== "BIDIRECTIONAL" && (
              <button
                type="button"
                onClick={onForcePreview}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-md border border-destructive/40 px-3 py-2 text-sm font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-40"
              >
                <ShieldAlert className="h-4 w-4" />
                {t("Đồng bộ cưỡng bức", "Force Sync")}
              </button>
            )}
          </>
        )}
      </div>

      <InlineNotice show={!busy && forceMode} tone="warning" visibleClassName="mt-4">
        {t(
          `Xem trước đồng bộ cưỡng bức: sẽ xóa ${forceDeletes} bản ghi dư ở đích và ghi đè ${forceOverwrites} bản ghi khác nguồn. Dữ liệu đám mây được đánh dấu xóa; tệp cục bộ được chuyển vào .novelos/trash.`,
          `Force preview: ${forceDeletes} surplus target records will be deleted and ${forceOverwrites} differing records overwritten. Cloud data is soft-deleted; Local files move to .novelos/trash.`,
        )}
      </InlineNotice>

      <InlineNotice show={busy} tone="neutral" visibleClassName="mt-4">
        <span className="inline-flex items-center gap-2">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          {t(
            progress
              ? `Đang đồng bộ ${progress.processed}/${progress.total} bản ghi${progress.sourceRef ? ` · ${progress.sourceRef}` : ""}`
              : "Đang đối chiếu dữ liệu cục bộ và đám mây…",
            progress
              ? `Syncing ${progress.processed}/${progress.total} records${progress.sourceRef ? ` · ${progress.sourceRef}` : ""}`
              : "Comparing Local and Cloud data…",
          )}
        </span>
      </InlineNotice>

      <InlineNotice show={!busy && Boolean(error)} tone="error" visibleClassName="mt-4">
        {t("Thao tác không hoàn tất", "Operation did not complete")}: {error}
      </InlineNotice>

      <InlineNotice show={pendingCommitCount > 0} tone="warning" visibleClassName="mt-4">
        <span>
          {t(
            `${pendingCommitCount} thay đổi trên đám mây đang chờ ghi nhận knowledgeVersion. Dữ liệu đã gửi không cần tải lên lại.`,
            `${pendingCommitCount} Cloud changes are waiting for a knowledgeVersion commit. Uploaded data does not need to be sent again.`,
          )}
        </span>
        <button type="button" onClick={onRetryCommit} disabled={busy} className="ml-2 font-medium underline underline-offset-4 disabled:opacity-40">
          {t("Hoàn tất ghi nhận", "Finish commit")}
        </button>
      </InlineNotice>

      <InlineNotice
        show={!busy && !error && pendingCommitCount === 0 && Boolean(summary) && !forceMode}
        tone={summary?.conflicts ? "warning" : "success"}
        visibleClassName="mt-4"
      >
        {summary ? previewResultMessage(summary, t) : null}
      </InlineNotice>

      <InlineNotice
        show={!busy && !error && Boolean(summary?.skipped)}
        tone="neutral"
        visibleClassName="mt-2"
      >
        {t(
          `${summary?.skipped ?? 0} bản ghi chỉ có ở đầu đích nên được giữ nguyên. Hãy chọn chiều đồng bộ có bản ghi đó làm nguồn nếu bạn muốn chép sang đầu còn lại.`,
          `${summary?.skipped ?? 0} target-only records are kept in place. Choose the direction that makes their current endpoint the source if you want to copy them to the other side.`,
        )}
      </InlineNotice>

      <InlineNotice
        show={!busy && !error && pendingCommitCount === 0 && !plan}
        tone="neutral"
        visibleClassName="mt-4"
      >
        {t(
          "Chưa có kết quả. Chọn hướng rồi bấm “Xem trước thay đổi”; NovelOS sẽ báo rõ số bản ghi có thể đồng bộ và số xung đột.",
          "No result yet. Choose a direction and select “Preview changes”; NovelOS will report syncable records and conflicts.",
        )}
      </InlineNotice>
    </section>
  );
}

function previewResultMessage(
  summary: ReturnType<typeof summarizeSyncPlan>,
  t: (vi: string, en: string) => string,
): string {
  if (summary.state === "NO_CHANGES") {
    return t(
      `Đã xem trước: không có bản ghi nào cần ghi. ${summary.unchanged} không đổi, ${summary.skipped} bỏ qua.`,
      `Preview complete: no records need to be written. ${summary.unchanged} unchanged, ${summary.skipped} skipped.`,
    );
  }
  if (summary.state === "CONFLICTS_ONLY") {
    return t(
      `Đã xem trước: chưa có thay đổi tự động; ${summary.conflicts} xung đột cần bạn quyết định.`,
      `Preview complete: there are no automatic changes; ${summary.conflicts} conflicts need your decision.`,
    );
  }
  return t(
    `Đã xem trước: ${summary.actionable} bản ghi sẵn sàng cập nhật (${summary.cloudWrites} lên đám mây, ${summary.localWrites} về máy); ${summary.conflicts} xung đột; ${summary.unchanged} không đổi.`,
    `Preview complete: ${summary.actionable} records ready (${summary.cloudWrites} to Cloud, ${summary.localWrites} to Local); ${summary.conflicts} conflicts; ${summary.unchanged} unchanged.`,
  );
}

function syncActionLabel(
  action: (typeof ACTION_ORDER)[number],
  t: (vi: string, en: string) => string,
): string {
  const labels: Record<(typeof ACTION_ORDER)[number], readonly [string, string]> = {
    CREATE_CLOUD: ["Tạo trên đám mây", "Create Cloud"],
    DELETE_LOCAL: ["Xóa bản cục bộ", "Delete Local"],
    DELETE_CLOUD: ["Xóa bản đám mây", "Delete Cloud"],
    UPDATE_CLOUD: ["Cập nhật đám mây", "Update Cloud"],
    CREATE_LOCAL: ["Tạo bản cục bộ", "Create Local"],
    UPDATE_LOCAL: ["Cập nhật cục bộ", "Update Local"],
    CONFLICT: ["Xung đột", "Conflict"],
    UNCHANGED: ["Không đổi", "Unchanged"],
    SKIP: ["Bỏ qua", "Skip"],
  };
  return t(...labels[action]);
}

function DirectionButton({
  active,
  label,
  description,
  icon,
  onClick,
}: {
  active: boolean;
  label: string;
  description: string;
  icon: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-md border p-3 text-left ${
        active ? "border-jade/40 bg-jade/10" : "border-border hover:bg-card/60"
      }`}
    >
      <div className="flex items-center gap-2 text-sm font-medium">
        {icon} {label}
      </div>
      <div className="mt-1 text-xs text-muted-foreground">{description}</div>
    </button>
  );
}
