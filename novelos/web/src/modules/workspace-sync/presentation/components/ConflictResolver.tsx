import {
  CheckCircle2,
  Columns2,
  FileDiff,
  GitMerge,
  List,
  Loader2,
  SkipForward,
} from "lucide-react";
import type { ReactNode } from "react";
import type {
  ConflictDraft,
  ConflictResolution,
  ConflictResolutionResult,
  SyncPlanItem,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
import { containsMergeConflictMarkers } from "@/modules/workspace-sync/domain/three-way-merge.mjs";
import {
  SplitDiff,
  UnifiedDiff,
} from "@/modules/workspace-sync/presentation/components/ConflictDiffComponents";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { MarkdownPreviewEditor } from "@/modules/studio/presentation/components/file-viewers/MarkdownPreviewEditor";
import {
  useConflictComparison,
  type VersionKey,
} from "@/modules/workspace-sync/presentation/hooks/useConflictComparison";

export function ConflictResolver({
  item,
  draft,
  mergedContent,
  result,
  busy,
  onMergedContent,
  onResolve,
}: {
  item: SyncPlanItem | null;
  draft: ConflictDraft | null;
  mergedContent: string;
  result: ConflictResolutionResult | null;
  busy: boolean;
  onMergedContent: (content: string) => void;
  onResolve: (resolution: ConflictResolution) => void;
}) {
  const { t } = useUiLanguage();
  const comparisonState = useConflictComparison(draft, item);
  const {
    comparisons,
    comparisonKey,
    setComparisonKey,
    view,
    setView,
    comparison,
    lines,
    splitRows,
    changes,
    leftDeleted,
    rightDeleted,
  } = comparisonState;

  if (!item || !draft) {
    return (
      <section
        className="xianxia-panel grid min-h-56 place-items-center p-5 text-center text-sm text-muted-foreground"
        aria-busy={busy}
      >
        {busy ? (
          <span className="flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("Đang mở xung đột…", "Opening conflict…")}
          </span>
        ) : (
          t(
            "Chọn một xung đột để so sánh bản cục bộ, bản đám mây và bản gốc.",
            "Select a conflict to compare Local, Cloud, and the base version.",
          )
        )}
      </section>
    );
  }

  const mergeAvailable = Boolean(
    item.local && item.cloud && !item.cloud.deleted,
  );
  const hasUnresolvedMarkers = containsMergeConflictMarkers(mergedContent);
  const leftName = versionName(comparison.left, t);
  const rightName = versionName(comparison.right, t);
  const missingBase = item.reason === "UNRELATED_COPIES";

  return (
    <section
      className="xianxia-panel relative min-w-0 overflow-hidden p-0"
      aria-busy={busy}
    >
      <div inert={busy}>
        <header className="flex min-w-0 items-start gap-3 border-b border-border bg-background/30 px-4 py-3">
          <FileDiff className="mt-0.5 h-5 w-5 shrink-0 text-amber-200" />
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-semibold">
              {item.local?.title ?? item.cloud?.title ?? item.syncId}
            </h2>
            <div className="mt-1 flex min-w-0 flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] text-muted-foreground">
              <span className="truncate">
                {item.local?.sourceRef ?? item.cloud?.sourceRef ?? item.syncId}
              </span>
              <span className="shrink-0">{t("mã đồng bộ", "sync ID")}: {item.syncId}</span>
            </div>
          </div>
          <span className="shrink-0 rounded border border-amber-300/25 bg-amber-300/5 px-2 py-1 text-[11px] font-medium text-amber-100">
            {t("CẦN QUYẾT ĐỊNH", "REVIEW REQUIRED")}
          </span>
        </header>

        <div className="border-b border-border px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label={t(
                "Chọn cặp phiên bản để so sánh",
                "Choose versions to compare",
              )}
              className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-background/35 p-1"
            >
              {comparisons.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  aria-pressed={comparisonKey === option.key}
                  onClick={() => setComparisonKey(option.key)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    comparisonKey === option.key
                      ? "bg-jade/15 text-jade shadow-sm"
                      : "text-muted-foreground hover:bg-card/70 hover:text-foreground"
                  }`}
                >
                  {versionName(option.left, t)}{" "}
                  <span className="px-0.5 opacity-50">↔</span>{" "}
                  {versionName(option.right, t)}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="rounded-full border border-emerald-300/20 bg-emerald-300/5 px-2 py-1 font-mono text-[11px] text-emerald-200">
                +{changes.added}
              </span>
              <span className="rounded-full border border-destructive/20 bg-destructive/5 px-2 py-1 font-mono text-[11px] text-destructive">
                −{changes.removed}
              </span>
              <div className="ml-1 flex rounded-md border border-border bg-background/35 p-0.5">
                <ViewButton
                  active={view === "split"}
                  label={t("So sánh song song", "Side-by-side diff")}
                  onClick={() => setView("split")}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                </ViewButton>
                <ViewButton
                  active={view === "unified"}
                  label={t("So sánh hợp nhất", "Unified diff")}
                  onClick={() => setView("unified")}
                >
                  <List className="h-3.5 w-3.5" />
                </ViewButton>
              </div>
            </div>
          </div>

          {missingBase && (
            <p className="mt-3 rounded-md border border-amber-300/20 bg-amber-300/5 px-3 py-2 text-xs leading-5 text-amber-100/80">
              {t(
                "Hai bản chưa có nền chung; chế độ Cục bộ ↔ Đám mây đang hiển thị toàn bộ khác biệt giữa chúng.",
                "These copies have no common base; Local ↔ Cloud shows the full difference between them.",
              )}
            </p>
          )}
        </div>

        <div className="min-w-0 border-b border-border">
          {view === "split" ? (
            <SplitDiff
              key={`${draft.syncId}-${comparison.key}`}
              rows={splitRows}
              hasChanges={changes.added + changes.removed > 0}
              leftName={leftName}
              rightName={rightName}
              leftDeleted={leftDeleted}
              rightDeleted={rightDeleted}
              emptyLabel={t(
                "Hai phiên bản giống nhau.",
                "These versions are identical.",
              )}
            />
          ) : (
            <UnifiedDiff
              lines={lines}
              hasChanges={changes.added + changes.removed > 0}
              leftName={leftName}
              rightName={rightName}
              emptyLabel={t(
                "Hai phiên bản giống nhau.",
                "These versions are identical.",
              )}
            />
          )}
        </div>

        <div className="p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <GitMerge className="h-4 w-4 text-jade" />
              {t("Kết quả gộp — có thể chỉnh sửa", "Merged result — editable")}
            </div>
            {hasUnresolvedMarkers && (
              <span className="rounded-full border border-amber-300/25 bg-amber-300/5 px-2 py-1 text-[11px] text-amber-100">
                {t("Còn marker cần xử lý", "Conflict markers remain")}
              </span>
            )}
          </div>
          {(item.local?.recordType ?? item.cloud?.recordType) === "PROJECT_DATA" ? (
            <textarea
              value={mergedContent}
              onChange={(event) => onMergedContent(event.target.value)}
              disabled={!mergeAvailable || busy}
              spellCheck={false}
              className="min-h-[18rem] w-full resize-y rounded-lg border border-input bg-background/55 p-3 font-mono text-xs leading-6 text-foreground outline-none focus:border-jade disabled:opacity-50"
              aria-label={t("Nội dung sau khi gộp", "Merged content")}
            />
          ) : (
            <MarkdownPreviewEditor
              key={item.syncId}
              value={mergedContent}
              onChange={onMergedContent}
              disabled={!mergeAvailable || busy}
              ariaLabel={t("Nội dung Markdown sau khi gộp", "Merged Markdown content")}
              editorClassName="min-h-[18rem] bg-background/55 p-3 text-xs leading-6"
              previewClassName="min-h-[18rem]"
            />
          )}
          {!mergeAvailable && (
            <p className="mt-2 text-xs text-muted-foreground">
              {t(
                "Một đầu đã bị xóa nên không thể tự động gộp nội dung. Hãy chọn giữ bản cục bộ hoặc bản đám mây.",
                "One side is deleted, so content merge is unavailable. Choose Local or Cloud.",
              )}
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
            <ResolutionButton
              disabled={busy}
              onClick={() => onResolve("USE_LOCAL")}
              label={
                item.local
                  ? t("Dùng bản cục bộ", "Use Local")
                  : t("Chấp nhận xóa bản cục bộ", "Accept Local deletion")
              }
            />
            <ResolutionButton
              disabled={busy}
              onClick={() => onResolve("USE_CLOUD")}
              label={
                item.cloud && !item.cloud.deleted
                  ? t("Dùng bản đám mây", "Use Cloud")
                  : t("Chấp nhận xóa bản đám mây", "Accept Cloud deletion")
              }
            />
            <button
              type="button"
              onClick={() => onResolve("MERGE")}
              disabled={busy || !mergeAvailable || !mergedContent.trim()}
              className="inline-flex items-center gap-2 rounded-md border border-jade/40 bg-jade/10 px-3 py-2 text-sm font-medium text-jade transition-colors hover:bg-jade/15 disabled:opacity-40"
            >
              <CheckCircle2 className="h-4 w-4" />
              {t("Dùng bản đã gộp", "Resolve merged result")}
            </button>
            <button
              type="button"
              onClick={() => onResolve("SKIP")}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-card/60 hover:text-foreground disabled:opacity-40"
            >
              <SkipForward className="h-4 w-4" />
              {t("Bỏ qua", "Skip")}
            </button>
          </div>

          {result?.message && (
            <p className="mt-3 rounded-md border border-amber-300/30 bg-amber-300/5 p-3 text-xs text-amber-200">
              {result.message}
            </p>
          )}
        </div>
      </div>
      {busy && (
        <div
          role="status"
          className="absolute inset-0 z-10 flex items-start justify-center bg-background/65 p-6 pt-24 backdrop-blur-[2px]"
        >
          <span className="flex items-center gap-2 rounded-md border border-jade/30 bg-card px-4 py-3 text-sm font-medium text-jade shadow-lg">
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("Đang xử lý xung đột…", "Resolving conflict…")}
          </span>
        </div>
      )}
    </section>
  );
}

function versionName(
  version: VersionKey,
  t: (vi: string, en: string) => string,
): string {
  if (version === "base") return t("BẢN NỀN", "BASE");
  if (version === "local") return t("CỤC BỘ", "LOCAL");
  return t("ĐÁM MÂY", "CLOUD");
}

function ViewButton({
  active,
  label,
  onClick,
  children,
}: {
  active: boolean;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`rounded p-1.5 transition-colors ${active ? "bg-jade/15 text-jade" : "text-muted-foreground hover:text-foreground"}`}
    >
      {children}
    </button>
  );
}

function ResolutionButton({
  disabled,
  label,
  onClick,
}: {
  disabled: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="rounded-md border border-border px-3 py-2 text-sm transition-colors hover:bg-card/60 disabled:opacity-40"
    >
      {label}
    </button>
  );
}
