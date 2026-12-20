import { useQuery } from "@tanstack/react-query";
import { useId, useMemo, useState } from "react";
import { ArrowRight, BookOpenText, CheckCheck, ListTree, Network, ListOrdered } from "lucide-react";
import { cloudChapterTimeline } from "@/modules/cloud-workspace/domain/cloud-chapter-timeline";
import { CloudProjectOverview } from "@/modules/cloud-workspace/presentation/components/CloudProjectOverview";
import type { useCloudWorkspaceController } from "@/modules/cloud-workspace/presentation/hooks/useCloudWorkspaceController";
import { cloudWorkspaceService } from "@/modules/cloud-workspace/services/cloud-workspace.service";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { SecondaryInfoButton, SecondaryInfoDrawer } from "@/shared/presentation/SecondaryInfoDrawer";

type Controller = ReturnType<typeof useCloudWorkspaceController>;

/**
 * Author-facing project dashboard (cloud + local candidate). This is the
 * screen authors land on inside a project — not HomeDashboardPage, which
 * only serves /dashboard. Key numbers (2x2 mobile, four columns desktop,
 * always rendered) and the Insights drawer therefore live here; writing
 * steps and the context graph are secondary and sit in that drawer.
 */
export function CloudAuthorHome({
  cloud,
  onSelectTab,
  onOpenRecord,
}: {
  cloud: Controller;
  onSelectTab: (tab: StudioTab) => void;
  onOpenRecord: (syncId: string) => void;
}) {
  const { t } = useUiLanguage();
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [graphOpen, setGraphOpen] = useState(false);
  const graphId = useId();
  const isLocal = cloud.dataSource === "local";
  const projectId = cloud.project!.id;
  const userId = cloud.session?.userId ?? null;
  const localRecords = useMemo(() => isLocal && cloud.view
    ? [...cloud.view.records, ...cloud.view.chapterRawRecords, ...cloud.view.chapterApprovedRecords]
    : [], [cloud.view, isLocal]);
  const localTimeline = useMemo(() => cloudChapterTimeline(localRecords), [localRecords]);
  const page = useQuery({
    queryKey: ["cloud-workspace", "chapter-timeline", userId, projectId, "overview"],
    queryFn: () => cloudWorkspaceService.timelinePage(projectId),
    enabled: Boolean(userId && projectId && !isLocal),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const points = isLocal ? localTimeline.points : page.data?.points ?? [];
  const latestChapter = isLocal ? localTimeline.latestChapter : page.data?.latestChapter ?? 0;
  const current = points.find((point) => point.isCurrent) ?? (isLocal ? points.at(-1) : points[0]) ?? null;
  const loading = isLocal ? cloud.contentLoading : page.isPending;
  const writtenCount = points.filter((point) => point.sourceStatus !== "planned").length;
  const stats: [string, string][] = [
    [current ? String(current.chapter) : "—", t("Chương hiện tại", "Current chapter")],
    [latestChapter > 0 ? String(latestChapter) : "—", t("Chương mới nhất", "Latest chapter")],
    [String(writtenCount), t("Mốc chương đã nạp", "Chapter milestones loaded")],
    [String(current?.projections.length ?? 0), t("Nhân vật được chiếu", "Characters projected")],
  ];
  const openTab = (tab: StudioTab) => {
    setInsightsOpen(false);
    onSelectTab(tab);
  };

  return (
    <div className="grid min-w-0 max-w-full gap-2.5 overflow-x-clip sm:gap-4">
      <header className="flex items-start justify-between gap-2 sm:items-end sm:gap-3">
        <div className="min-w-0 flex-1">
          <p className="editorial-kicker truncate text-jade">{t("Bàn làm việc của tác giả", "Author workspace")}</p>
          <h2 className="xianxia-literary mt-0.5 line-clamp-2 text-lg font-medium leading-snug text-foreground sm:mt-1 sm:text-3xl sm:leading-tight">
            {current
              ? (current.isCurrent
                ? t("Tiếp tục từ chương " + current.chapter, "Continue from chapter " + current.chapter)
                : t("Chương " + current.chapter + " đang dự kiến", "Chapter " + current.chapter + " is planned"))
              : t("Bắt đầu câu chuyện của bạn", "Start your story")}
          </h2>
        </div>
        <SecondaryInfoButton label="Insights" onClick={() => setInsightsOpen(true)} />
      </header>

      {/* Key numbers first screen: 2x2 on mobile, one row on desktop.
          Always rendered so loading/empty data never hides the grid. */}
      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label={t("Số chính hôm nay", "Today's key numbers")}>
        {stats.map(([value, label]) => (
          <div key={label} className="min-w-0 rounded-md border border-border bg-card px-2.5 py-2 sm:p-3">
            <div className="text-lg font-semibold leading-6 tabular-nums text-foreground sm:text-2xl sm:leading-8">
              {loading && value === "0" ? "…" : value}
            </div>
            <div className="mt-0.5 truncate text-xs text-muted-foreground">{label}</div>
          </div>
        ))}
      </section>

      <section className="xianxia-panel author-card p-4 sm:p-8" aria-label={t("Tiếp tục sáng tác", "Resume writing")}>
        <p className="line-clamp-2 max-w-2xl text-sm leading-6 text-muted-foreground sm:leading-7">
          {current?.title || t(
            "Có thể viết ngay hoặc xây dựng dàn ý trước. Dàn ý là công cụ định hướng, không phải điều kiện bắt buộc để viết.",
            "Start with prose or build an outline first. Outlining is helpful, not required to begin writing.",
          )}
        </p>
        {loading ? <p role="status" className="mt-2 text-xs text-muted-foreground">
          {t("Đang xác định chương hiện tại…", "Checking the current chapter…")}
        </p> : null}
        {!isLocal && page.isError ? (
          <p role="alert" className="mt-2 text-xs text-amber-ink">
            {t("Chưa tải được chương hiện tại.", "Could not load the current chapter.")}
            {" "}
            <button type="button" className="underline" onClick={() => void page.refetch()}>
              {t("Thử lại", "Retry")}
            </button>
          </p>
        ) : null}
        <button
          type="button"
          className="xianxia-primary-action mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 px-5 text-sm font-semibold sm:mt-6 sm:w-auto"
          onClick={() => onSelectTab("editor")}
        >
          <BookOpenText className="h-4 w-4" />
          {t("Tiếp tục viết", "Continue writing")}
          <ArrowRight className="h-4 w-4" />
        </button>
      </section>

      <SecondaryInfoDrawer
        open={insightsOpen}
        onClose={() => setInsightsOpen(false)}
        title={t("Insights: các bước sáng tác và đồ thị bối cảnh", "Insights: writing steps and context graph")}
        description={t("Lối tắt phụ và đồ thị tra cứu; số chính và việc viết vẫn ở màn hình chính.", "Secondary shortcuts and the lookup graph; key numbers and writing stay on the main screen.")}
        wide
      >
        <div className="grid gap-4">
      <section aria-label={t("Các bước sáng tác", "Writing steps")} className="grid gap-3 sm:grid-cols-3">
        <button type="button" onClick={() => openTab("outline")}
          className="xianxia-panel flex min-h-11 items-start gap-3 p-4 text-left transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-28">
          <ListTree className="mt-0.5 h-5 w-5 shrink-0 text-jade" />
          <span><strong className="block text-sm text-foreground">{t("Dàn ý", "Outline")}</strong>
            <span className="mt-1 block text-xs leading-5 text-muted-foreground">
              {t("Định hướng truyện và liên kết tri thức", "Plan story structure and linked context")}
            </span>
          </span>
        </button>
        <button type="button" onClick={() => openTab("plans")}
          className="xianxia-panel flex min-h-11 items-start gap-3 p-4 text-left transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-28">
          <ListOrdered className="mt-0.5 h-5 w-5 shrink-0 text-jade" />
          <span><strong className="block text-sm text-foreground">{t("Danh sách chương", "Chapter list")}</strong>
            <span className="mt-1 block text-xs leading-5 text-muted-foreground">
              {t("Sắp xếp các chương độc lập với dàn ý", "Organize chapters separately from outline nodes")}
            </span>
          </span>
        </button>
        <button type="button" onClick={() => openTab("reviews")}
          className="xianxia-panel flex min-h-11 items-start gap-3 p-4 text-left transition-colors hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:min-h-28">
          <CheckCheck className="mt-0.5 h-5 w-5 shrink-0 text-jade" />
          <span><strong className="block text-sm text-foreground">{t("Duyệt đề xuất", "Review proposals")}</strong>
            <span className="mt-1 block text-xs leading-5 text-muted-foreground">
              {t("Đọc và quyết định các đề xuất đang chờ", "Read and decide on pending proposals")}
            </span>
          </span>
        </button>
      </section>

      <section className="xianxia-panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <Network className="mt-1 h-5 w-5 shrink-0 text-muted-foreground" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-foreground">{t("Đồ thị bối cảnh", "Context graph")}</h2>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {t("Mở khi cần tra cứu các mốc thế giới và hình chiếu nhân vật.",
                  "Open when you need world milestones and character projections.")}
              </p>
            </div>
          </div>
          <button type="button" aria-expanded={graphOpen} aria-controls={graphId}
            onClick={() => setGraphOpen((value) => !value)}
            className="inline-flex min-h-11 items-center rounded-md border border-border px-3 text-sm text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            {graphOpen ? t("Ẩn đồ thị", "Hide graph") : t("Xem đồ thị", "View graph")}
          </button>
        </div>
        <div id={graphId} hidden={!graphOpen} className="mt-4 min-w-0 overflow-x-clip">
          {graphOpen ? <CloudProjectOverview cloud={cloud} onOpenRecord={onOpenRecord} /> : null}
        </div>
      </section>
        </div>
      </SecondaryInfoDrawer>
    </div>
  );
}
