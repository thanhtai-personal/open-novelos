import { Columns2, List } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { diffLines } from "@/modules/workspace-sync/domain/conflict-line-diff.mjs";
import { SplitDiff, UnifiedDiff } from "@/modules/workspace-sync/presentation/components/ConflictDiffComponents";
import { alignChangedLines } from "@/modules/workspace-sync/presentation/utils/conflict-diff-layout";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function ReviewDiffViewer({
  current,
  proposed,
  currentLabel,
  proposedLabel,
}: {
  current: string;
  proposed: string;
  currentLabel?: string;
  proposedLabel?: string;
}) {
  const { t } = useUiLanguage();
  const [view, setView] = useState<"split" | "unified">("split");
  // Split diff is unreadable on phones/tablets: default unified below lg.
  // Applied after mount so SSR markup and first client render agree.
  useEffect(() => {
    if (window.matchMedia("(max-width: 1023px)").matches) setView("unified");
  }, []);
  const lines = useMemo(() => diffLines(current, proposed), [current, proposed]);
  const rows = useMemo(() => alignChangedLines(lines), [lines]);
  const added = lines.filter((line) => line.kind === "add").length;
  const removed = lines.filter((line) => line.kind === "remove").length;
  const leftName = currentLabel ?? t("Hiện tại", "Current");
  const rightName = proposedLabel ?? t("Đề xuất", "Proposed");
  const emptyLabel = t("Hai phiên bản giống nhau.", "These versions are identical.");

  return (
    <div className="min-w-0 overflow-hidden rounded-md border border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card px-3 py-2">
        <div className="flex gap-2 font-mono text-[11px]">
          <span className="text-jade">+{added}</span>
          <span className="text-destructive">−{removed}</span>
        </div>
        <div role="group" aria-label={t("Chế độ xem thay đổi", "Change view mode")} className="flex gap-1">
          <button type="button" onClick={() => setView("split")} aria-pressed={view === "split"} className={`max-lg:hidden inline-flex min-h-11 items-center gap-1.5 rounded px-2 text-xs ${view === "split" ? "bg-jade/10 text-jade" : "text-muted-foreground hover:text-foreground"}`}>
            <Columns2 className="h-3.5 w-3.5" /> {t("Song song", "Side by side")}
          </button>
          <button type="button" onClick={() => setView("unified")} aria-pressed={view === "unified"} className={`inline-flex min-h-11 items-center gap-1.5 rounded px-2 text-xs ${view === "unified" ? "bg-jade/10 text-jade" : "text-muted-foreground hover:text-foreground"}`}>
            <List className="h-3.5 w-3.5" /> {t("Hợp nhất", "Unified")}
          </button>
        </div>
      </div>
      {view === "split" ? (
        <SplitDiff rows={rows} hasChanges={added + removed > 0} leftName={leftName} rightName={rightName} leftDeleted={false} rightDeleted={false} emptyLabel={emptyLabel} />
      ) : (
        <UnifiedDiff lines={lines} hasChanges={added + removed > 0} leftName={leftName} rightName={rightName} emptyLabel={emptyLabel} />
      )}
    </div>
  );
}
