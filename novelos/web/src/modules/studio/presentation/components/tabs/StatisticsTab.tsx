import { Activity, BookOpenText, FileSearch, FileText, GitBranch, Network, RefreshCw, Sparkles } from "lucide-react";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { shortHash } from "@/modules/studio/presentation/utils/studio-formatters";
import { Metric } from "@/modules/studio/presentation/components/StudioUi";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { formatUiNumber } from "@/shared/i18n/formatters";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";

export function StatisticsTab({ studio }: { studio: StudioController }) {
  const { language, t } = useUiLanguage();
  const { data, busy, sync } = studio;
  if (!data) return null;
  const graph = data.storyGraph;
  const semanticPending = graph.coverage.pendingSemanticMigrations.length;

  return (
    <div className="grid gap-5">
      <EditorialPageHeader compact eyebrow={t("Thống kê dự án", "Project statistics")} title={t("Tiến độ truyện", "Story progress")} description={t("Chỉ để xem nhanh: dàn ý, chương và nguồn đã tới đâu. Việc viết vẫn bắt đầu ở trang viết chương.", "A quick read-only view of outline, chapters, and source. Writing still starts in the chapter editor.")} actions={
          <button onClick={() => void sync()} disabled={busy !== null} className="inline-flex h-10 items-center gap-2 rounded-md border border-border px-3 text-sm text-foreground hover:border-jade/25 hover:bg-secondary disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${busy === "sync" ? "animate-spin" : ""}`} /> {t("Đồng bộ graph", "Sync graph")}
          </button>
      } />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric icon={<Network className="h-4 w-4" />} label={t("Đồ thị truyện", "Story graph")} value={`${formatUiNumber(graph.counts.nodes, language)} ${t("nút", "nodes")}`} sub={`${formatUiNumber(graph.counts.edges, language)} ${t("cạnh", "edges")} · ${graph.status}`} />
        <Metric icon={<GitBranch className="h-4 w-4" />} label={t("Dàn ý", "Outline")} value={`${graph.counts.outlineNodes} arc`} sub={`${graph.linkedLists.outline.length} linked list`} />
        <Metric icon={<BookOpenText className="h-4 w-4" />} label={t("Đồ thị chương", "Chapter graph")} value={`${graph.counts.chapterNodes} ${t("nút", "nodes")}`} sub={`${data.story.lastCompletedChapter} ${t("chương đã chốt", "settled chapters")}`} />
        <Metric icon={<Sparkles className="h-4 w-4" />} label={t("Phục bút", "Foreshadowing")} value={`${graph.counts.foreshadowNodes} ${t("nút", "nodes")}`} sub={t("Điểm gieo và điểm hồi đáp là các cạnh tùy chọn", "placement / payoff are optional edges")} />
        <Metric icon={<FileSearch className="h-4 w-4" />} label={t("Nguồn đã đưa vào đồ thị", "Graphed sources")} value={`${graph.coverage.sourceNodes}/${graph.coverage.indexedSourceFiles}`} sub={`${graph.coverage.ungraphedSourceFiles.length} ${t("nguồn chưa vào đồ thị", "sources not yet in graph")}`} />
        <Metric icon={<Activity className="h-4 w-4" />} label={t("Đang chờ phân tích ngữ nghĩa", "Semantic pending")} value={String(semanticPending)} sub={t("Các nút nguồn còn cần tách thành nút con theo ngữ nghĩa", "Source nodes still need semantic child extraction")} />
        <Metric icon={<FileText className="h-4 w-4" />} label={t("Bản thô chờ duyệt", "Raw drafts awaiting review")} value={String(data.rawChapters.length)} />
        <Metric icon={<GitBranch className="h-4 w-4" />} label={t("Phiên bản tri thức", "Knowledge version")} value={shortHash(data.knowledge.version, language)} sub={data.preflight.derivedStale ? t("Trạng thái suy ra có thể cần đồng bộ", "Derived state may need sync") : t("Nguồn đã qua kiểm tra sơ bộ", "Source passed preflight")} />
      </section>

      <section className="grid border-y border-border/70 xl:grid-cols-2">
        <div className="py-5 xl:pr-5">
          <div className="text-sm font-semibold text-slate-200">{t("Độ phủ graph", "Graph coverage")}</div>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <StatRow language={language} label={t("Nút gần với Canon", "Canon-like nodes")} value={graph.counts.canonLikeNodes} />
            <StatRow language={language} label={t("Nút nguồn", "Source nodes")} value={graph.counts.sourceNodes} />
            <StatRow language={language} label={t("Lỗi nghiêm trọng", "Critical issues")} value={graph.counts.criticalIssues} />
            <StatRow language={language} label={t("Cảnh báo", "Warnings")} value={graph.counts.warnings} />
          </dl>
        </div>
        <div className="border-t border-border/70 py-5 xl:border-l xl:border-t-0 xl:pl-5">
          <div className="text-sm font-semibold text-slate-200">{t("Nguồn chỉ mục", "Indexed source")}</div>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <StatRow language={language} label={t("Tệp", "Files")} value={data.source.fileCount} />
            <StatRow language={language} label={t("Phân đoạn", "Sections")} value={data.source.sectionCount} />
            <StatRow language={language} label={t("Chương kế hoạch cao nhất", "Max planned chapter")} value={data.story.maxPlannedChapter} />
            <StatRow language={language} label={t("Chương bản thô", "Raw chapters")} value={data.rawChapters.length} />
          </dl>
        </div>
      </section>
    </div>
  );
}

function StatRow({ label, value, language }: { label: string; value: number; language: Parameters<typeof formatUiNumber>[1] }) {
  return <div className="border-t border-border px-1 py-3"><dt className="text-muted-foreground">{label}</dt><dd className="mt-1 text-base font-semibold text-foreground">{formatUiNumber(value, language)}</dd></div>;
}
