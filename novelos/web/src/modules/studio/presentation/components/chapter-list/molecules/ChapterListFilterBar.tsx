import { Search } from "lucide-react";
import type { StoryGraphNode } from "@/modules/studio/domain/studio.types";
import { GraphViewModeSwitch } from "@/modules/studio/presentation/components/graph/atoms/GraphViewModeSwitch";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function ChapterListFilterBar({
  displayMode,
  setDisplayMode,
  chapterQuery,
  setChapterQuery,
  outlineFilter,
  setOutlineFilter,
  chapterStatus,
  setChapterStatus,
  outlineNodes,
  listCount,
  graphCount,
}: {
  displayMode: "graph" | "list";
  setDisplayMode: (mode: "graph" | "list") => void;
  chapterQuery: string;
  setChapterQuery: (value: string) => void;
  outlineFilter: string;
  setOutlineFilter: (value: string) => void;
  chapterStatus: string;
  setChapterStatus: (value: string) => void;
  outlineNodes: StoryGraphNode[];
  listCount: number;
  graphCount: number;
}) {
  const { t } = useUiLanguage();
  return (
    <section className="border-y border-border/70 bg-background/20 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" />
          <input value={chapterQuery} onChange={(event) => setChapterQuery(event.target.value)} aria-label={t("Tìm chương", "Search chapters")} placeholder={t("Tìm số chương, tiêu đề hoặc tóm tắt…", "Search chapter number, title or summary…")} className="h-10 w-full rounded-md border border-slate-800 bg-slate-950/80 pl-9 pr-3 text-sm text-slate-200 outline-none placeholder:text-slate-600 focus:border-emerald-300/40" />
          {chapterQuery ? <button type="button" onClick={() => setChapterQuery("")} aria-label={t("Xóa tìm kiếm", "Clear search")} className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded text-slate-500 hover:text-slate-200">×</button> : null}
        </div>
        <select value={outlineFilter} aria-label={t("Lọc theo mạch dàn ý", "Filter by outline arc")} onChange={(event) => setOutlineFilter(event.target.value)} className="h-10 rounded-md border border-slate-800 bg-slate-950/80 px-3 text-xs text-slate-200 outline-none [color-scheme:dark] [&>option]:bg-slate-950 [&>option]:text-slate-200">
          <option value="all">{t("Mọi mạch truyện trong dàn ý", "All outline arcs")}</option>
          {outlineNodes.map((node) => <option key={node.id} value={node.id}>{node.label}</option>)}
        </select>
        <select value={chapterStatus} aria-label={t("Lọc theo trạng thái chương", "Filter by chapter status")} onChange={(event) => setChapterStatus(event.target.value)} className="h-10 rounded-md border border-slate-800 bg-slate-950/80 px-3 text-xs text-slate-200 outline-none [color-scheme:dark] [&>option]:bg-slate-950 [&>option]:text-slate-200">
          <option value="all">{t("Mọi trạng thái", "All statuses")}</option>
          <option value="planned">{t("Đã lên kế hoạch", "Planned")}</option>
          <option value="settled">{t("Đã chốt diễn biến", "Settled")}</option>
        </select>
        <span className="min-w-20 text-center text-[11px] text-slate-600">{displayMode === "list" ? listCount : graphCount} {t("chương", "chapters")}</span>
        <GraphViewModeSwitch mode={displayMode} onChange={setDisplayMode} />
      </div>
    </section>
  );
}
