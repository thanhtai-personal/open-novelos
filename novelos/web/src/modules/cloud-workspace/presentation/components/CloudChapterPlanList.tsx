import { FileText, Network, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { StoryGraphNode } from "@/modules/studio/domain/studio.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";

export function CloudChapterPlanList({
  nodes,
  selectedId,
  onSelect,
  totalPlanNodes,
}: {
  nodes: StoryGraphNode[];
  selectedId: string | null;
  onSelect: (node: StoryGraphNode) => void;
  totalPlanNodes: number;
}) {
  const { t } = useUiLanguage();
  const [search, setSearch] = useState("");
  const chapterNodes = useMemo(() => {
    const chapters = nodes.filter((node) => node.kind === "chapter");
    const needle = search.trim().toLocaleLowerCase("vi");
    if (!needle) return chapters;
    return chapters.filter((node) =>
      (node.label || "").toLocaleLowerCase("vi").includes(needle)
      || node.id.toLocaleLowerCase("vi").includes(needle));
  }, [nodes, search]);
  return (
    <section className="overflow-hidden rounded-md border border-border bg-card" aria-label={t("Danh sách các node chương", "Chapter node list")}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{t("Các chương thuộc kế hoạch", "Chapters in the plan")}</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("Chọn chương để xem các liên kết Graph thực tế. Đây không phải cây node dàn ý.", "Select a chapter to inspect real Graph links. This is not an outline hierarchy.")}
          </p>
        </div>
        <span className="text-xs tabular-nums text-muted-foreground">{chapterNodes.length} {t("chương hiển thị", "shown")}</span>
      </header>
      <div className="relative border-b border-border px-4 py-2.5">
        <Search className="pointer-events-none absolute left-7 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          aria-label={t("Tìm chương", "Search chapters")}
          placeholder={t("Tìm chương theo tên…", "Search chapters by title…")}
          className="w-full rounded-md border border-input bg-background/50 py-2 pl-9 pr-9 text-sm text-foreground outline-none focus:border-jade"
        />
        {search ? (
          <button type="button" aria-label={t("Xóa tìm kiếm", "Clear search")} onClick={() => setSearch("")}
            className="absolute right-6 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      {!search.trim() && totalPlanNodes > chapterNodes.length ? (
        <p role="status" className="border-b border-border bg-background/40 px-4 py-2 text-xs text-amber-ink">
          {t(`Đang xem ${chapterNodes.length}/${totalPlanNodes} node chương từ bản chiếu. Đồ thị và danh sách hiện chỉ hiển thị một phần để giữ hiệu năng; không coi đây là toàn bộ chương.`,
            `Showing ${chapterNodes.length}/${totalPlanNodes} chapter nodes from the projection. Only a subset is loaded for performance, not the entire registry.`)}
        </p>
      ) : null}
      {chapterNodes.length ? (
        <ol className="divide-y divide-border">
          {chapterNodes.map((node) => (
            <li key={node.id}>
              <button
                type="button"
                onClick={() => onSelect(node)}
                aria-pressed={selectedId === node.id}
                className={`flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary ${selectedId === node.id ? "bg-jade/10" : ""}`}
              >
                <FileText className="h-4 w-4 shrink-0 text-jade" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{node.label || node.id}</span>
                  <span className="block truncate text-[11px] text-muted-foreground">{node.status ? localizeUiEnum(node.status, t) : t("Chưa có trạng thái", "No status")}</span>
                </span>
                <Network className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <div className="px-4 py-7 text-sm text-muted-foreground">
          {search.trim()
            ? t(`Không có chương nào khớp “${search.trim()}” trong danh sách đã tải.`, `No loaded chapter matches “${search.trim()}”.`)
            : t("Chưa có chương trong danh sách đang tải. Bạn vẫn có thể viết chương trước, rồi bổ sung cấu trúc và liên kết sau.", "No chapters in the loaded list. You may write a chapter first and build its structure and links later.")}
        </div>
      )}
    </section>
  );
}
