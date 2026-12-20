import { AlertTriangle, FileText, Loader2 } from "lucide-react";
import type {
  SyncConflictReason,
  SyncPlanItem,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function ConflictInbox({
  items,
  selectedId,
  busy,
  onSelect,
}: {
  items: SyncPlanItem[];
  selectedId: string | null;
  busy: boolean;
  onSelect: (item: SyncPlanItem) => void;
}) {
  const { t } = useUiLanguage();
  if (!items.length) {
    return (
      <section className="xianxia-panel p-4">
        <div className="flex items-center gap-2 text-jade">
          <AlertTriangle className="h-4 w-4" />
          <span className="text-sm font-medium">
            {t("Không có xung đột", "No conflicts")}
          </span>
        </div>
      </section>
    );
  }

  return (
    <section className="xianxia-panel p-4" aria-busy={busy}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-amber-200" />
            <h2 className="font-semibold">
              {t("Hộp xung đột", "Conflict Inbox")}
            </h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {items.length} {t("xung đột chưa xử lý", "unresolved conflicts")}
          </p>
        </div>
      </div>

      <div className="mt-4 grid max-h-[32rem] gap-2 overflow-auto">
        {items.map((item) => (
          <button
            key={item.syncId}
            type="button"
            disabled={busy}
            onClick={() => onSelect(item)}
            className={`rounded-md border p-3 text-left transition-opacity disabled:cursor-wait disabled:opacity-60 ${
              selectedId === item.syncId
                ? "border-amber-300/40 bg-amber-300/10"
                : "border-border hover:bg-card/60"
            }`}
          >
            <div className="flex items-start gap-2">
              {busy && selectedId === item.syncId ? (
                <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-jade" />
              ) : (
                <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              )}
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">
                  {item.local?.title ?? item.cloud?.title ?? item.syncId}
                </div>
                <div className="mt-1 text-xs text-amber-200">
                  {reasonLabel(item.reason, t)}
                </div>
                <div className="mt-1 truncate font-mono text-[11px] text-muted-foreground">
                  {item.local?.sourceRef ??
                    item.cloud?.sourceRef ??
                    item.syncId}
                </div>
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

const REASON_LABELS = {
  BOTH_CHANGED: [
    "Cả bản cục bộ và bản đám mây đều thay đổi",
    "Both Local and Cloud changed",
  ],
  TARGET_CHANGED: [
    "Đầu đích đã thay đổi sau lần đồng bộ trước",
    "Target changed since last sync",
  ],
  LOCAL_DELETED: [
    "Bản cục bộ đã xóa, bản đám mây vẫn tồn tại hoặc đã thay đổi",
    "Local deleted, Cloud still exists/changed",
  ],
  CLOUD_DELETED: [
    "Bản đám mây đã xóa, bản cục bộ vẫn tồn tại hoặc đã thay đổi",
    "Cloud deleted, Local still exists/changed",
  ],
  UNRELATED_COPIES: [
    "Hai bản chưa có common base",
    "Copies do not have a common base",
  ],
} satisfies Record<SyncConflictReason, readonly [string, string]>;

function reasonLabel(
  reason: SyncPlanItem["reason"],
  t: (vi: string, en: string) => string,
): string {
  const copy =
    reason && Object.prototype.hasOwnProperty.call(REASON_LABELS, reason)
      ? REASON_LABELS[reason]
      : undefined;
  return copy
    ? t(...copy)
    : t("Cần tác giả quyết định", "Author decision required");
}
