import { GitBranch, ListOrdered, PenLine } from "lucide-react";
import type { StoryGraphView } from "@/modules/studio/domain/studio.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type Mode = "outline" | "chapters";
type NavigationAction = "write" | "outline" | "chapters";

export function OutlineChapterWorkflowHeader({
  mode,
  graph,
  onNavigate,
}: {
  mode: Mode;
  graph?: StoryGraphView | null;
  onNavigate: (action: NavigationAction) => void;
}) {
  const { t } = useUiLanguage();
  const actions = [
    { id: "write" as const, Icon: PenLine, vi: "Viết chương", en: "Write chapter" },
    { id: "outline" as const, Icon: GitBranch, vi: "Dàn ý", en: "Outline" },
    { id: "chapters" as const, Icon: ListOrdered, vi: "Danh sách chương", en: "Chapter list" },
  ];
  // These counts are taken from actual graph edges; absent connections are never inferred.
  const parentEdges = graph?.edges.filter((edge) =>
    ["outline_parent", "outline_refines_parent", "refines_to"].includes(edge.kind)).length ?? 0;
  const canonEdges = graph?.edges.filter((edge) => edge.kind === "outline_links_canon").length ?? 0;
  const chapterEdges = graph?.edges.filter((edge) =>
    ["chapter_uses_outline", "chapter_candidate_outline"].includes(edge.kind)).length ?? 0;

  return (
    <section className="rounded-md border border-border bg-card/55 px-2 py-2 sm:px-3" aria-label={t("Lộ trình sáng tác", "Authoring workflow")}>
      <div className="flex items-center gap-2">
        <nav className="flex min-w-0 flex-1 gap-2 overflow-x-auto" aria-label={t("Các bước sáng tác", "Writing steps")}>
          {actions.map(({ id, Icon, vi, en }) => (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              aria-current={id === mode ? "page" : undefined}
              className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-md border px-3 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${id === mode ? "border-jade/45 bg-jade/10 text-jade" : id === "write" ? "border-primary/45 bg-primary/10 text-foreground hover:bg-primary/15" : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
            >
              <Icon className="h-4 w-4" />
              {t(vi, en)}
            </button>
          ))}
        </nav>
      </div>
      <details className="mt-1 text-xs text-muted-foreground">
        <summary className="w-fit cursor-pointer py-1 hover:text-foreground">{t("Giới thiệu & số liên kết", "About & link counts")}</summary>
      <p className="mt-2 leading-5">
        {mode === "outline"
          ? t("Mỗi mục dàn ý định hướng một phạm vi truyện, có thể bao trùm nhiều chương. Bạn được viết chương ngay, không cần dàn ý trước.", "Each outline item guides a story scope and may cover many chapters. You can write now without an outline.")
          : t("Danh sách này quản lý từng chương. Chương có thể gắn với dàn ý và ngữ cảnh truyện khi cần; thiếu liên kết chỉ là nhắc nhẹ, không cấm viết.", "This list tracks individual chapters. Chapters may link to the outline and story context when useful; missing links are advisory, never a writing gate.")}
      </p>
      {graph ? (
        <>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1" aria-label={t("Số liên kết theo loại", "Graph edges by type")}>
            <span>{t("Phân cấp / tinh luyện", "Parent / refinement")}: <b className="tabular-nums text-foreground">{parentEdges}</b></span>
            <span>{t("Dàn ý → Ngữ cảnh truyện", "Outline → Story context")}: <b className="tabular-nums text-foreground">{canonEdges}</b></span>
            <span>{t("Chương → Dàn ý", "Chapter → Outline")}: <b className="tabular-nums text-foreground">{chapterEdges}</b></span>
          </div>
          <p className="mt-1 text-[11px]">{t("Số liệu phản ánh bản chiếu hiện tại; không ngầm tạo cạnh hay coi cạnh chưa tải là bằng không tuyệt đối.", "Counts describe the currently loaded projection; no links are inferred or created.")}</p>
        </>
      ) : null}
      </details>
    </section>
  );
}
