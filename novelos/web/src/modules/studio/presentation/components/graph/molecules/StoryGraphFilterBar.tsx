import { Search } from "lucide-react";
import { useState } from "react";
import { SecondaryDrawerButton, StudioSecondaryDrawer } from "@/modules/studio/presentation/components/StudioSecondaryDrawer";
import { GraphViewModeSwitch, type StoryGraphDisplayMode } from "@/modules/studio/presentation/components/graph/atoms/GraphViewModeSwitch";
import { kindLabel, statusLabel } from "@/modules/studio/presentation/components/graph/storyGraphLabels";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function StoryGraphFilterBar({
  mode,
  onModeChange,
  query,
  onQueryChange,
  kind,
  onKindChange,
  status,
  onStatusChange,
  kinds,
  statuses,
  resultCount,
}: {
  mode: StoryGraphDisplayMode;
  onModeChange: (mode: StoryGraphDisplayMode) => void;
  query: string;
  onQueryChange: (value: string) => void;
  kind: string;
  onKindChange: (value: string) => void;
  status: string;
  onStatusChange: (value: string) => void;
  kinds: string[];
  statuses: string[];
  resultCount: number;
}) {
  const { t } = useUiLanguage();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeCount = (kind !== "all" ? 1 : 0) + (status !== "all" ? 1 : 0);
  return (
    <div className="sticky top-0 z-20 flex items-center gap-2 border-y border-border/70 bg-background/95 py-2 backdrop-blur">
      <div className="relative min-w-0 flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder={t("Tìm theo tên, trạng thái hoặc nội dung…", "Search by name, status, or content…")}
          className="h-10 w-full rounded-md border border-border bg-card pl-9 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-jade focus-visible:ring-2 focus-visible:ring-jade/30"
        />
      </div>
      <SecondaryDrawerButton label={t("Bộ lọc", "Filters")} activeCount={activeCount} onClick={() => setFiltersOpen(true)} />
      <StudioSecondaryDrawer open={filtersOpen} title={t("Bộ lọc dàn ý", "Outline filters")} onClose={() => setFiltersOpen(false)}>
        <div className="grid gap-3">
      <label className="grid gap-1.5 text-xs text-muted-foreground">
        <span>{t("Loại mục", "Entry type")}</span>
        <select value={kind} onChange={(event) => onKindChange(event.target.value)} className="h-11 rounded-md border border-border bg-card px-3 text-sm text-foreground outline-none [&>option]:bg-card [&>option]:text-foreground">
          <option value="all">{t("Mọi loại mục", "All types")}</option>
          {kinds.map((value) => <option key={value} value={value}>{kindLabel(value, t)}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-xs text-muted-foreground">
        <span>{t("Trạng thái", "Status")}</span>
      <select value={status} onChange={(event) => onStatusChange(event.target.value)} className="h-11 rounded-md border border-border bg-card px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-jade/30 [&>option]:bg-card [&>option]:text-foreground">
        <option value="all">{t("Mọi trạng thái", "All statuses")}</option>
        {statuses.map((value) => <option key={value} value={value}>{statusLabel(value, t)}</option>)}
      </select>
      </label>
      {activeCount > 0 ? (
        <button type="button" onClick={() => { onKindChange("all"); onStatusChange("all"); }} className="min-h-11 rounded-md border border-border px-3 text-sm text-foreground hover:bg-secondary">
          {t("Xóa bộ lọc", "Clear filters")}
        </button>
      ) : null}
        </div>
      </StudioSecondaryDrawer>
      <span className="hidden shrink-0 text-center text-[11px] text-muted-foreground sm:block">{resultCount} {t("mục", "entries")}</span>
      <GraphViewModeSwitch mode={mode} onChange={onModeChange} />
    </div>
  );
}
