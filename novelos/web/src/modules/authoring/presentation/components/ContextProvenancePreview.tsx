import { BookOpenText, FileText, GitBranch, Link2, Orbit } from "lucide-react";
import type { ReactNode } from "react";
import type { JsonObject, ProjectDashboard, StoryGraphNode } from "@/modules/studio/domain/studio.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { kindLabel } from "@/modules/studio/presentation/components/graph/storyGraphLabels";

type ProvenanceItem = {
  id: string;
  label: string;
  kind: string;
  reason: "temporal_anchor" | "chapter_plan" | "graph_relation";
  relation?: string;
  sourcePaths: string[];
};

type Translate = (vi: string, en: string) => string;

function jsonObject(value: unknown): JsonObject | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : null;
}

function strings(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string" && Boolean(item.trim())) : [];
}

function nodeSourcePaths(node: StoryGraphNode) {
  const data = jsonObject(node.data);
  const paths = [
    typeof node.provenance.sourceFile === "string" ? node.provenance.sourceFile : "",
    typeof data?.ownerSource === "string" ? data.ownerSource : "",
    ...strings(data?.ownerSources),
  ].map((path) => path.trim()).filter(Boolean);
  return [...new Set(paths)];
}

function chapterNodeId(chapter: number) {
  return `CHAPTER-${String(chapter).padStart(4, "0")}`;
}

function contextProvenanceItems(data: ProjectDashboard, chapter: number, t: Translate): ProvenanceItem[] {
  const graph = data.storyGraph;
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const items = new Map<string, ProvenanceItem>();
  const addNode = (node: StoryGraphNode | undefined, reason: ProvenanceItem["reason"], relation?: string) => {
    if (!node) return;
    const existing = items.get(node.id);
    if (existing) {
      if (reason === "chapter_plan" && existing.reason === "graph_relation") existing.reason = reason;
      return;
    }
    items.set(node.id, {
      id: node.id,
      label: node.label || node.id,
      kind: node.kind || node.subtype || "node",
      reason,
      relation,
      sourcePaths: nodeSourcePaths(node),
    });
  };

  for (const id of data.story.plan.outlineNodeIds) addNode(byId.get(id), "chapter_plan", "outlineNodeIds");
  for (const id of data.story.plan.canonNodeIds) addNode(byId.get(id), "chapter_plan", "canonNodeIds");

  const chapterId = chapterNodeId(chapter);
  for (const edge of graph.edges) {
    if (edge.from !== chapterId) continue;
    if (!["chapter_uses_outline", "chapter_candidate_outline", "chapter_uses_canon"].includes(edge.kind)) continue;
    addNode(byId.get(edge.to), "graph_relation", edge.kind);
  }

  const activePoint = data.inspector.chapterTimeline.chapters.find((point) => point.isCurrent === true)
    ?? data.inspector.chapterTimeline.chapters.find((point) => point.chapter === data.inspector.chapterTimeline.latestChapter);
  if (activePoint) {
    const sourceFiles = strings(activePoint.sourceFiles);
    items.set(`timeline:${data.inspector.chapterTimeline.latestChapter}`, {
      id: `timeline:${data.inspector.chapterTimeline.latestChapter}`,
      label: data.inspector.chapterTimeline.latestChapter > 0
        ? t(`Dòng thời gian hiện hành · Ch.${data.inspector.chapterTimeline.latestChapter}`, `Active Timeline · Ch.${data.inspector.chapterTimeline.latestChapter}`)
        : t("Dòng thời gian hiện hành", "Active Timeline"),
      kind: "timeline",
      reason: "temporal_anchor",
      sourcePaths: sourceFiles,
    });
  }

  return [...items.values()].slice(0, 10);
}

export function ContextProvenancePreview({ data, chapter }: { data: ProjectDashboard; chapter: number }) {
  const { t } = useUiLanguage();
  const items = contextProvenanceItems(data, chapter, t);

  return (
    <section className="grid gap-2 border-b border-border/70 pb-4">
      <div>
        <h3 className="font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">{t("Nguồn gốc · Vì sao ngữ cảnh này liên quan?", "Provenance · Why is this context relevant?")}</h3>
        <p className="mt-1 text-[11px] leading-5 text-muted-foreground">{t("Chỉ hiển thị những quan hệ có bằng chứng trong trạng thái dự án: mốc thời gian, tham chiếu từ kế hoạch chương hoặc cạnh của đồ thị truyện. Đây không phải danh sách nút cuối cùng mà bộ biên dịch ngữ cảnh đã chọn tại thời điểm gửi yêu cầu.", "Only relationships evidenced by current project state are shown: temporal anchor, chapter-plan references, or story-graph edges. This is not the final node list selected by the request-time context compiler.")}</p>
      </div>

      {items.length ? (
        <div className="grid gap-2">
          {items.map((item) => <ProvenanceRow key={item.id} item={item} />)}
        </div>
      ) : (
        <p className="border-l-2 border-amber-ink/60 px-3 py-1 text-xs leading-5 text-muted-foreground">{t("Trạng thái dự án hiện tại chưa cung cấp nguồn gốc rõ ràng từ kế hoạch hoặc đồ thị cho chương này. Bước chuẩn bị AI vẫn có thể tìm ngữ cảnh ngữ nghĩa khi gửi yêu cầu, nhưng Studio chưa có bằng chứng để hiển thị trước lựa chọn đó.", "Current project state exposes no explicit plan/graph provenance for this chapter. AI prepare may still discover semantic context at request time, but Studio has no evidence to preview that selection here.")}</p>
      )}
    </section>
  );
}

function ProvenanceRow({ item }: { item: ProvenanceItem }) {
  const { t } = useUiLanguage();
  const reason = item.reason === "temporal_anchor"
    ? t("Mốc liền mạch hiện tại", "Current continuity anchor")
    : item.reason === "chapter_plan"
      ? t("Được kế hoạch chương tham chiếu trực tiếp", "Directly referenced by the chapter plan")
      : relationLabel(item.relation, t);
  const icon: ReactNode = item.reason === "temporal_anchor"
    ? <Orbit className="h-3.5 w-3.5" />
    : item.reason === "chapter_plan"
      ? <BookOpenText className="h-3.5 w-3.5" />
      : <GitBranch className="h-3.5 w-3.5" />;

  return (
    <article className="border border-border bg-background/55 px-3 py-3">
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center bg-jade/10 text-jade">{icon}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-xs font-medium text-foreground">{item.label}</span>
            <span className="font-mono text-[10px] uppercase tracking-[.08em] text-muted-foreground">{item.kind === "timeline" ? t("Dòng thời gian", "Timeline") : kindLabel(item.kind, t)}</span>
          </div>
          <div className="mt-1 flex items-start gap-1.5 text-[11px] leading-5 text-muted-foreground"><Link2 className="mt-1 h-3 w-3 shrink-0 text-indigo-300" /><span>{reason}</span></div>
          {item.sourcePaths.length ? (
            <div className="mt-2 grid gap-1 border-t border-border/60 pt-2">
              {item.sourcePaths.slice(0, 3).map((path) => <div key={path} className="flex min-w-0 items-center gap-1.5 font-mono text-[10px] text-muted-foreground/80"><FileText className="h-3 w-3 shrink-0" /><span className="truncate">{path}</span></div>)}
            </div>
          ) : <div className="mt-2 font-mono text-[10px] text-muted-foreground/60">{t("Nút này không có đường dẫn nguồn trực tiếp", "No direct source path is exposed on this node")}</div>}
        </div>
      </div>
    </article>
  );
}

function relationLabel(relation: string | undefined, t: (vi: string, en: string) => string) {
  if (relation === "chapter_uses_canon") return t("Đồ thị truyện liên kết chương này với nút Canon", "Story graph links this chapter to the Canon node");
  if (relation === "chapter_uses_outline") return t("Đồ thị truyện ghi nhận chương sử dụng nút dàn ý này", "Story graph records this chapter using this outline node");
  if (relation === "chapter_candidate_outline") return t("Đồ thị truyện đánh dấu nút dàn ý này là ứng viên cho chương", "Story graph marks this outline node as a candidate for the chapter");
  return t("Có quan hệ trực tiếp trong đồ thị truyện", "A direct story-graph relationship exists");
}
