import { ArrowDown, ArrowUp, PenLine, Plus, Search, Trash2 } from "lucide-react";
import { ActionButton } from "@/shared/presentation/ActionButton";
import type { ChapterListController } from "@/modules/studio/presentation/hooks/useChapterListController";
import { CHAPTER_PAGE_SIZE } from "@/modules/studio/presentation/hooks/useChapterListController";
import { AutoGrowTextarea } from "@/modules/studio/presentation/components/tabs/ChapterListTextarea";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { formatUiNumber } from "@/shared/i18n/formatters";

export function ChapterListTable({ controller }: { controller: ChapterListController }) {
  const { language, t } = useUiLanguage();
  const { view, rows, browser } = controller;
  if (!view) return null;

  const {
    filteredRowEntries,
  } = browser;

  return (
    <section className="overflow-hidden border-y border-border/70">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-200">
            <span>{controller.displayRowsOrigin === "source" ? t("Đang xem danh sách hiện hành", "Viewing current list") : t("Đang chỉnh bản nháp", "Editing draft")} · {rows.length} {t("chương", "chapters")}</span>
            <span className="rounded-full border border-slate-700 px-2 py-0.5 text-[11px] font-medium text-slate-500">{t("Hiện hành", "Current")} · {view.sourceRows.length} {t("chương", "chapters")}</span>
            {view.draftSourceChanged
              ? <span className="rounded-full border border-amber-300/20 bg-amber-300/5 px-2 py-0.5 text-[11px] font-medium text-amber-200">{t("Cần đặt lại nền nguồn", "Source rebase required")}</span>
              : view.draftDirty
                ? <span className="rounded-full border border-indigo-300/20 bg-indigo-300/5 px-2 py-0.5 text-[11px] font-medium text-indigo-200">{t("Có chỉnh sửa", "Modified")}</span>
                : <span className="rounded-full border border-emerald-300/20 bg-emerald-300/5 px-2 py-0.5 text-[11px] font-medium text-emerald-200">{t("Khớp nguồn", "Matches source")}</span>}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {t("Đang hiển thị", "Showing")} {filteredRowEntries.length ? controller.visibleStart + 1 : 0}–{controller.visibleEnd} / {formatUiNumber(filteredRowEntries.length, language)} {t("chương sau lọc", "filtered chapters")} · {t("tổng", "total")} {formatUiNumber(rows.length, language)}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center border border-slate-700 bg-slate-950/50 p-1">
            <span className="pl-2 text-[11px] text-slate-500">{t("Chương", "Chapter")}</span>
            <input
              type="number"
              min={1}
              value={controller.goToChapter}
              onChange={(event) => controller.setGoToChapter(Math.max(1, Number(event.target.value) || 1))}
              onKeyDown={(event) => { if (event.key === "Enter") controller.jumpToChapter(); }}
              aria-label={t("Nhập số chương cần đi tới", "Enter chapter number to jump to")}
              className="w-20 bg-transparent px-2 py-1.5 text-sm text-slate-200 outline-none"
            />
            <ActionButton size="sm" variant="ghost" onClick={controller.jumpToChapter} icon={<Search className="h-3.5 w-3.5" />}>{t("Đi tới", "Go")}</ActionButton>
          </div>
          <ActionButton size="sm" variant="ghost" onClick={controller.addRow} icon={<Plus className="h-3.5 w-3.5" />}>{t("Thêm chương", "Add chapter")}</ActionButton>
        </div>
      </header>

      <div className="max-h-[62vh] overflow-auto scroll-smooth pb-24">
        {controller.hasMoreBefore && (
          <div className="sticky top-0 z-10 flex justify-center border-b border-slate-800/80 bg-slate-950/90 p-2">
            <ActionButton size="sm" variant="secondary" onClick={controller.loadPrevious} icon={<ArrowUp className="h-3.5 w-3.5" />}>{t("Tải", "Load")} {Math.min(CHAPTER_PAGE_SIZE, controller.visibleStart)} {t("chương trước", "previous chapters")}</ActionButton>
          </div>
        )}

        {controller.visibleRows.map(({ row, index }) => {
          const expanded = controller.expandedRowIndex === index;
          return (
            <div
              id={`chapter-row-${row.chapter}`}
              key={`${row.chapter}-${index}`}
              onFocus={() => controller.setExpandedRowIndex(index)}
              onBlur={(event) => controller.collapseRowWhenFocusLeaves(event, index)}
              className={`grid scroll-mt-16 items-start gap-2 border-b p-3 transition-[background-color,border-color] duration-200 md:grid-cols-[5rem_minmax(12rem,.8fr)_minmax(18rem,1.6fr)_7rem_2.5rem] ${controller.highlightChapter === row.chapter || expanded ? "border-emerald-300/40 bg-emerald-300/[.045]" : "border-slate-800/70"}`}
            >
              <input type="number" min={1} value={row.chapter} onChange={(event) => controller.updateRow(index, { chapter: Number(event.target.value) })} className="rounded-md border border-slate-800 bg-slate-950 px-2 py-2 text-sm" />
              <AutoGrowTextarea value={row.title} onChange={(event) => controller.updateRow(index, { title: event.target.value.normalize("NFC") })} expanded={expanded} collapsedRows={1} placeholder={t("Tiêu đề", "Title")} className="rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm leading-5" />
              <AutoGrowTextarea value={row.summary} onChange={(event) => controller.updateRow(index, { summary: event.target.value.normalize("NFC") })} expanded={expanded} collapsedRows={2} placeholder={t("Tóm tắt/hướng chương", "Summary / chapter direction")} className="rounded-md border border-slate-800 bg-slate-950 px-3 py-2 text-sm leading-5" />
              <ActionButton size="sm" variant="success" onClick={() => void controller.openWriter(row.chapter)} icon={<PenLine className="h-3.5 w-3.5" />}>{t("Viết", "Write")}</ActionButton>
              <ActionButton size="sm" variant="ghost" aria-label={t("Xóa", "Delete")} onClick={() => controller.removeRow(index)} className="w-9 px-0 text-slate-600 hover:text-red-300" icon={<Trash2 className="h-4 w-4" />}><span className="sr-only">{t("Xóa", "Delete")}</span></ActionButton>
            </div>
          );
        })}

        {controller.hasMoreAfter && (
          <div className="sticky bottom-0 z-10 flex justify-center border-t border-slate-800/80 bg-slate-950/90 p-3">
            <ActionButton variant="secondary" onClick={controller.loadMore} icon={<ArrowDown className="h-4 w-4" />}>{t("Tải thêm", "Load")} {Math.min(CHAPTER_PAGE_SIZE, filteredRowEntries.length - controller.visibleEnd)} {t("chương nữa", "more chapters")}</ActionButton>
          </div>
        )}
      </div>
    </section>
  );
}
