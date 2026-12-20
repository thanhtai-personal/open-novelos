import { BookOpenText, GitBranch, Link2, Search } from "lucide-react";
import { useMemo, useState } from "react";
import type { StoryGraphView } from "@/modules/studio/domain/studio.types";
import { selectLinkedWritingContext } from "@/modules/authoring/domain/linked-writing-context.mjs";
import type { LinkedWritingContextItem } from "@/modules/authoring/domain/linked-writing-context.mjs";
import { kindLabel, statusLabel } from "@/modules/studio/presentation/components/graph/storyGraphLabels";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type Filter = "all" | "outline" | "canon" | "character" | "resource";
function groupOf(kind: string): Filter {
  if (kind === "outline") return "outline";
  if (kind === "character" || kind === "character-projection") return "character";
  if (["canon", "world", "faction", "geography", "fact", "artifact", "artifact-collection", "character-collection"].includes(kind)) return "canon";
  return "resource";
}
function reason(item: LinkedWritingContextItem, t: (vi: string, en: string) => string) {
  const names: Record<string, [string, string]> = {
    chapter_plan_outline: ["Kế hoạch chương → Dàn ý", "Chapter plan → Outline"],
    chapter_plan_canon: ["Kế hoạch chương → Canon", "Chapter plan → Canon"],
    chapter_uses_outline: ["Chương → Dàn ý", "Chapter → Outline"],
    chapter_candidate_outline: ["Chương → Dàn ý ứng viên", "Chapter → Candidate outline"],
    chapter_uses_canon: ["Chương → Canon", "Chapter → Canon"],
    outline_links_canon: ["Dàn ý → Canon", "Outline → Canon"],
    outline_uses_resource: ["Dàn ý → Tài nguyên", "Outline → Resource"],
    outline_character_appears: ["Dàn ý → Nhân vật", "Outline → Character"],
  };
  const labels = names[item.relation] ?? [item.relation, item.relation];
  return t(labels[0], labels[1]);
}
export function LinkedWritingContextPanel({ graph, chapterNumber, chapterSourceRef, chapterSyncId,
  outlineNodeIds, canonNodeIds, defaultFilter = "all" }: {
  graph: StoryGraphView | null | undefined; chapterNumber: number;
  chapterSourceRef?: string; chapterSyncId?: string;
  outlineNodeIds?: string[]; canonNodeIds?: string[]; defaultFilter?: Filter;
}) {
  const { t } = useUiLanguage();
  const [filter, setFilter] = useState<Filter>(defaultFilter);
  const [query, setQuery] = useState("");
  const context = useMemo(() => selectLinkedWritingContext({
    graph, chapterNumber, chapterSourceRef, chapterSyncId, outlineNodeIds, canonNodeIds,
  }), [graph, chapterNumber, chapterSourceRef, chapterSyncId, outlineNodeIds, canonNodeIds]);
  const results = context.items.filter((item) =>
    (filter === "all" || groupOf(item.kind) === filter)
    && (item.label + " " + item.summary + " " + item.sourcePaths.join(" ")).toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi")));
  const filters: { key: Filter; vi: string; en: string }[] = [
    { key: "all", vi: "Tất cả", en: "All" }, { key: "outline", vi: "Dàn ý", en: "Outline" },
    { key: "canon", vi: "Canon", en: "Canon" }, { key: "character", vi: "Nhân vật", en: "Characters" },
    { key: "resource", vi: "Motif / Skill / Khác", en: "Motifs / Skills / Other" },
  ];
  return (
    <section className="min-w-0 rounded-md border border-border bg-card/60 p-3 sm:p-4" aria-label={t("Thư viện liên kết cho chương", "Chapter-linked library")}>
      <div className="mb-3 flex items-start gap-2"><Link2 className="mt-0.5 h-4 w-4 shrink-0 text-jade" />
        <div><h3 className="text-sm font-semibold text-foreground">{t("Tài nguyên liên kết", "Linked resources")}</h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("Chỉ hiển thị node có liên kết tường minh từ kế hoạch chương hoặc Story Graph; không tải toàn bộ Canon, motif hay skill.", "Only explicit chapter-plan and Story Graph references, never automatic full-library retrieval.")}</p>
        </div>
      </div>
      {!context.available ? (
        <p role="status" className="border-l-2 border-amber-ink/60 py-2 pl-3 text-xs text-muted-foreground">{t("Story Graph chưa tải hoặc không khả dụng. Không thể kết luận chương chưa có liên kết.", "Story Graph not available; absence of data does not mean there are no links.")}</p>
      ) : (
        <>
          <div role="group" aria-label={t("Lọc liên kết", "Filter links")} className="mb-3 flex flex-wrap gap-1.5">{filters.map(({ key, vi, en }) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}
              className={filter === key ? "min-h-8 rounded-md border border-jade/40 bg-jade/10 px-2 py-1 text-[11px] text-jade focus-visible:ring-2 focus-visible:ring-primary" : "min-h-8 rounded-md border border-border px-2 py-1 text-[11px] text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary"}>
              {t(vi, en)}
            </button>
          ))}</div>
          {context.items.length > 0 ? (
            <label className="mb-3 flex items-center gap-2 rounded border border-input bg-background/60 px-2.5"><Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="sr-only">{t("Tìm trong các tài nguyên đã liên kết", "Search linked resources only")}</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Tìm trong liên kết...", "Search links...")} className="min-h-9 min-w-0 flex-1 bg-transparent text-xs outline-none" />
            </label>
          ) : null}
          <p className="mb-2 text-[11px] text-muted-foreground">{context.items.length} {t("node có bằng chứng liên kết trong bản chiếu", "nodes with explicit links in this projection")}</p>
          {context.truncated ? <p role="status" className="mb-2 text-xs text-amber-ink">{t("Chỉ hiển thị 30 node đầu; xem Story Graph để đọc đủ.", "Showing the first 30 nodes; inspect Story Graph for the rest.")}</p> : null}
          {results.length ? <ul className="grid gap-2">{results.map((item) => (
            <li key={item.id} className="rounded border border-border bg-background/50 p-3">
              <div className="flex items-start gap-2">
                {item.kind === "outline" ? <GitBranch className="mt-0.5 h-4 w-4 shrink-0 text-indigo-ink" /> : <BookOpenText className="mt-0.5 h-4 w-4 shrink-0 text-jade" />}
                <div className="min-w-0 flex-1"><div className="break-words text-xs font-semibold text-foreground">{item.label}</div>
                  <div className="mt-1 text-[11px] text-muted-foreground">{kindLabel(item.kind, t)} · {statusLabel(item.status, t)}</div>
                  <p className="mt-1 text-[11px] leading-5 text-muted-foreground">{reason(item, t)}</p>
                  {item.summary ? <p className="mt-1 line-clamp-3 text-xs leading-5 text-foreground/80">{item.summary}</p> : null}
                  {item.sourcePaths.length ? <details className="mt-2 text-[11px] text-muted-foreground">
                    <summary className="cursor-pointer py-1 hover:text-foreground">{t("Đường dẫn nguồn", "Source paths")}</summary>
                    <ul className="mt-1 grid gap-1">{item.sourcePaths.map((path) => <li key={path} className="break-all font-mono text-[11px]">{path}</li>)}</ul>
                  </details> : null}
                </div>
              </div>
            </li>
          ))}</ul> : <p className="rounded border border-dashed border-border px-3 py-4 text-xs leading-5 text-muted-foreground">
            {context.items.length ? t("Không tìm thấy tài nguyên liên kết phù hợp.", "No linked resources match this filter.") : t("Chưa có cạnh tham chiếu tới tài nguyên cho chương này trong bản chiếu đang xem. Vẫn có thể viết trước, nối node sau.", "No explicit reference edges in this projection. You can write first and connect nodes later.")}
          </p>}
        </>
      )}
    </section>
  );
}
