import { Cloud, HardDrive, Network, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useInfiniteQuery, useQueries, useQuery } from "@tanstack/react-query";
import { cloudWorkspaceStoryGraphPageQuery } from "@/modules/cloud-workspace/queries/cloud-workspace.queries";
import { cloudWorkspaceService } from "@/modules/cloud-workspace/services/cloud-workspace.service";
import { CloudApiError } from "@/modules/workspace-sync/domain/cloud-api-error";
import { buildUnifiedCloudStoryGraph, layerTimelineProjectionsOntoPagedCloudGraph } from "@/modules/cloud-workspace/domain/cloud-story-graph-projection.mjs";
import { cloudChapterTimeline } from "@/modules/cloud-workspace/domain/cloud-chapter-timeline";
import type { CloudTimelineWindowPoint } from "@/modules/cloud-workspace/domain/cloud-chapter-timeline";
import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import type { useCloudWorkspaceController } from "@/modules/cloud-workspace/presentation/hooks/useCloudWorkspaceController";
import type { StoryGraphNode } from "@/modules/studio/domain/studio.types";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";
import { StoryGraphCanvas } from "@/modules/studio/presentation/components/graph/organisms/StoryGraphCanvas";
import { GraphViewModeSwitch } from "@/modules/studio/presentation/components/graph/atoms/GraphViewModeSwitch";
import { OutlineHierarchyList } from "@/modules/studio/presentation/components/graph/molecules/OutlineHierarchyList";
import { StoryGraphNodeDrawer } from "@/modules/studio/presentation/components/StoryGraphNodeDrawer";
import { isCurrentOutlineNode } from "@/modules/studio/domain/outline-node-lifecycle.mjs";
import { CloudLocalPermissionPanel } from "@/modules/cloud-workspace/presentation/components/CloudLocalPermissionPanel";
import { CloudRecordEditor } from "@/modules/cloud-workspace/presentation/components/CloudRecordEditor";
import { resourceExplorerEnabled } from "@/modules/cloud-workspace/domain/resource-explorer-config";
import { CloudChapterPlanList } from "@/modules/cloud-workspace/presentation/components/CloudChapterPlanList";
import { CloudChapterListManager } from "@/modules/cloud-workspace/presentation/components/CloudChapterListManager";
import { CloudForeshadowList } from "@/modules/cloud-workspace/presentation/components/CloudForeshadowList";
import { OutlineChapterWorkflowHeader } from "@/modules/studio/presentation/components/outline/OutlineChapterWorkflowHeader";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { emptyCloudStoryGraph } from "@/modules/cloud-workspace/domain/cloud-story-graph-edit.mjs";
import { useCloudDrawer } from "@/modules/cloud-workspace/presentation/components/CloudDrawerHost";
import { useCloudStoryGraphState } from "@/modules/cloud-workspace/presentation/hooks/useCloudStoryGraphState";

type Controller = ReturnType<typeof useCloudWorkspaceController>;
const EMPTY_GRAPH = emptyCloudStoryGraph();

export function CloudStoryGraphView({ cloud, tab, onOpenReview, onUnsavedChange, onSelectTab }: { cloud: Controller; tab: StudioTab; onOpenReview?: (reviewId: string) => void; onUnsavedChange: (dirty: boolean) => void; onSelectTab: (tab: StudioTab, selectedResourceId?: string) => void }) {
  const { t } = useUiLanguage();
  const [chapterDisplayMode, setChapterDisplayMode] = useState<"list" | "graph">("list");
  const [foreshadowDisplayMode, setForeshadowDisplayMode] = useState<"list" | "graph">("list");
  const { openDrawer, closeDrawer, loadDrawerContent } = useCloudDrawer();
  // Reviews have their own screen; a graph page must not download every proposal.
  const state = useCloudStoryGraphState(cloud.project?.id, false);
  const [sourceEditorOpen, setSourceEditorOpen] = useState(false);
  useEffect(() => { setSourceEditorOpen(false); }, [tab, cloud.project?.id]);
  const { outlineMode, setOutlineMode, selectedNodeId, setSelectedNodeId, detailsOpen, setDetailsOpen, createKind, setCreateKind, outlineReviews } = state;
  const cloudPaged = cloud.dataSource === "cloud";
  const graphKind = tab === "outline" ? "outline" as const
    : tab === "plans" ? "chapter" as const : "foreshadow" as const;
  const [pageState, setPageState] = useState<{
    scope: string; cursors: (string | null)[]; snapshotId: string | null;
  }>({ scope: "", cursors: [null], snapshotId: null });
  const pageScope = `${cloud.project?.id ?? ""}:${tab}`;
  const activePage = pageState.scope === pageScope ? pageState : {
    scope: pageScope, cursors: [null], snapshotId: null,
  };
  const pageCursor = activePage.cursors[activePage.cursors.length - 1] ?? null;
  const graphPageQuery = useQuery(cloudWorkspaceStoryGraphPageQuery(
    cloud.session?.userId ?? null, cloud.project?.id ?? "",
    graphKind, pageCursor, activePage.snapshotId,
    cloudPaged && Boolean(cloud.project),
  ));
  const graphPage = cloudPaged ? graphPageQuery.data : null;
  // A mutation can activate a fresh Graph snapshot while a user is paging
  // through the old generation. Restart cursor pagination after a 409;
  // never continue mixing two snapshot versions.
  useEffect(() => {
    if (!cloudPaged || pageCursor === null) return;
    if (!(graphPageQuery.error instanceof CloudApiError)
      || graphPageQuery.error.status !== 409) return;
    setSelectedNodeId(null);
    setDetailsOpen(false);
    setPageState({ scope: pageScope, cursors: [null], snapshotId: null });
  }, [cloudPaged, graphPageQuery.error, pageCursor, pageScope, setDetailsOpen, setSelectedNodeId]);
  // Character Projection layering (spec §4, design §9.8). The unified graph
  // builder already accepts timeline points/profiles/generation; this view
  // is the first caller. The two graph paths do not share a record source,
  // so the timeline comes from two places:
  //
  // - Local (non-paged): the controller's workspace view already holds the
  //   records, so the timeline is derived from them with cloudChapterTimeline
  //   — the same derivation CloudChapterTimelineView uses — including the
  //   checkpoint generation pinned to the projection nodes.
  // - Cloud (paged): the controller loads no workspace snapshot here
  //   (cloudTabNeedsWorkspaceSnapshot is false for every tab), so the
  //   timeline comes from the server chapter-timeline endpoint, the same
  //   useInfiniteQuery pattern CloudPagedChapterTimelineView uses. Page
  //   points deliberately carry no projections (the server builds them with
  //   includeProjections: false), so each chapter on the loaded graph page
  //   that has projections gets one timelineDetail call — the same query
  //   keys the timeline tab uses, so the two tabs share cache. Chapters
  //   off the page are never detail-fetched.
  // While the timeline is still loading, or when any of it fails, the graph
  // falls back to exactly its current behaviour (no projection nodes from
  // the checkpoint; snapshot nodes are untouched). No extra UI is shown
  // for the timeline itself: a failed layer must never break the graph.
  const timelineRecords = useMemo(() => cloud.view
    ? [...cloud.view.records, ...cloud.view.chapterRawRecords, ...cloud.view.chapterApprovedRecords]
    : [], [cloud.view]);
  const localTimeline = useMemo(() => cloudChapterTimeline(timelineRecords), [timelineRecords]);
  const localTimelineProfiles = useMemo(() => timelineRecords
    .filter((record) => record.subtype === "CHARACTER_REFERENCE" && !record.deleted)
    .map((record) => ({ id: record.cloudId ?? record.syncId, label: record.title, sourcePath: record.sourceRef })),
  [timelineRecords]);
  const localTimelineGeneration = useMemo(() => timelineGenerationFromRecords(timelineRecords), [timelineRecords]);
  const timelineEnabled = cloudPaged && Boolean(cloud.project);
  const timelinePages = useInfiniteQuery({
    queryKey: ["cloud-workspace", "chapter-timeline", cloud.session?.userId ?? null, cloud.project?.id ?? ""],
    queryFn: ({ pageParam }) => cloudWorkspaceService.timelinePage(cloud.project!.id, pageParam),
    initialPageParam: null as number | null,
    getNextPageParam: (lastPage) => lastPage.nextBeforeChapter ?? undefined,
    enabled: timelineEnabled,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const timelineHasNextPage = timelinePages.hasNextPage;
  const timelineIsFetchingNextPage = timelinePages.isFetchingNextPage;
  const timelineFetchNextPage = timelinePages.fetchNextPage;
  // Timeline pages are light (points without projections); load every page
  // so the graph can tell which of its chapters has any projections at all.
  useEffect(() => {
    if (!timelineEnabled || !timelineHasNextPage || timelineIsFetchingNextPage) return;
    void timelineFetchNextPage();
  }, [timelineEnabled, timelineHasNextPage, timelineIsFetchingNextPage, timelineFetchNextPage]);
  const cloudTimelinePoints = useMemo(
    () => (timelinePages.data?.pages.flatMap((page) => page.points) ?? []).sort((a, b) => a.chapter - b.chapter),
    [timelinePages.data],
  );
  const pageChapterNumbers = useMemo(() => new Set(
    (graphPage?.nodes ?? [])
      .filter((node) => node.kind === "chapter")
      .map((node) => chapterNumberOfGraphNode(node))
      .filter((chapter): chapter is number => chapter !== null),
  ), [graphPage]);
  const detailChapters = useMemo(() => cloudTimelinePoints
    .filter((point) => pageChapterNumbers.has(point.chapter)
      && point.projectionStatus !== "missing" && point.sourceStatus !== "planned")
    .map((point) => point.chapter),
  [cloudTimelinePoints, pageChapterNumbers]);
  const timelineDetails = useQueries({
    queries: detailChapters.map((chapter) => ({
      queryKey: ["cloud-workspace", "chapter-timeline", cloud.session?.userId ?? null, cloud.project?.id ?? "", "detail", chapter] as const,
      queryFn: () => cloudWorkspaceService.timelineDetail(cloud.project!.id, chapter),
      enabled: timelineEnabled,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    })),
  });
  // The persisted graph page is already a projection. Never rebuild it from
  // a full workspace record snapshot in the browser.
  const partialGraph = useMemo(() => graphPage?.snapshotId ? {
    ...EMPTY_GRAPH,
    snapshotId: graphPage.snapshotId,
    contentHash: graphPage.contentHash ?? undefined,
    status: "ACTIVE",
    nodes: graphPage.nodes,
    edges: graphPage.edges,
    linkedLists: {
      ...EMPTY_GRAPH.linkedLists,
      chapterPlan: {
        nodeCount: graphPage.nodes.filter((node) => node.kind === "chapter").length,
        headIds: graphPage.nodes.filter((node) => node.kind === "chapter").slice(0, 1).map((node) => node.id),
        tailIds: graphPage.nodes.filter((node) => node.kind === "chapter").slice(-1).map((node) => node.id),
        nodeIds: graphPage.nodes.filter((node) => node.kind === "chapter").map((node) => node.id),
      },
    },
  } : null, [graphPage]);
  const rawGraph = cloudPaged ? partialGraph ?? EMPTY_GRAPH : cloud.storyGraph ?? EMPTY_GRAPH;
  const graph = useMemo(() => {
    if (cloudPaged) {
      if (!partialGraph) return null;
      // Not ready yet (still paging the timeline, or the fetch failed):
      // the unlayered page, exactly as before.
      if (!timelineEnabled || !timelinePages.isSuccess || timelinePages.hasNextPage) return partialGraph;
      const detailByChapter = new Map<number, CloudTimelineWindowPoint>();
      const profilesById = new Map<string, { id: string; label: string; sourcePath: string }>();
      for (const detail of timelineDetails) {
        const point = detail.data?.point;
        if (point) detailByChapter.set(point.chapter, point);
        for (const profile of detail.data?.profiles ?? []) {
          if (!profilesById.has(profile.id)) {
            profilesById.set(profile.id, { id: profile.id, label: profile.title, sourcePath: profile.sourceRef });
          }
        }
      }
      // A failed detail degrades to its page point (projections: []): that
      // chapter simply contributes no projection nodes this round.
      const points = cloudTimelinePoints.map((point) => detailByChapter.get(point.chapter) ?? point);
      // The server timeline endpoints return no checkpoint generation, so
      // the paged layer pins no generation (the overlay omits it).
      return layerTimelineProjectionsOntoPagedCloudGraph(partialGraph, points, [...profilesById.values()], null);
    }
    return buildUnifiedCloudStoryGraph(rawGraph, cloud.view?.records ?? [], outlineReviews.data ?? [],
      localTimeline.points, localTimelineProfiles, localTimelineGeneration);
  }, [cloudPaged, partialGraph, timelineEnabled, timelinePages.isSuccess, timelinePages.hasNextPage,
    timelineDetails, cloudTimelinePoints, rawGraph, cloud.view?.records, outlineReviews.data,
    localTimeline, localTimelineProfiles, localTimelineGeneration]);
  const nodes = useMemo(
    () => graph ? graphNodesForTab(graph.nodes, graph.edges, tab, graph.linkedLists.chapterPlan?.nodeIds ?? []) : [],
    [graph, tab],
  );
  const outlineNodes = useMemo(
    () => graph?.nodes.filter((node) => node.kind === "outline") ?? [],
    [graph],
  );
  const copy = graphCopy(tab, t);
  const recordEditorCopy = cloudGraphRecordEditorCopy(tab, t);
  const selectedNode = (tab === "outline" ? graph?.nodes ?? [] : nodes).find((node) => node.id === selectedNodeId) ?? null;
  const unstructuredOutlineCount = nodes.filter(
    (node) => isRecord(node.data) && node.data.requiresStructure === true,
  ).length;
  const manualNodeIds = useMemo(() => new Set(rawGraph.nodes.map((node) => node.id)), [rawGraph.nodes]);
  const canEditCloudGraph = cloud.dataSource === "cloud" && Boolean(cloud.project);
  const selectedNodeIsManual = Boolean(selectedNode && manualNodeIds.has(selectedNode.id)
    && !String(selectedNode.provenance?.source ?? "").startsWith("cloud-"));
  const drawerEdges = selectedNodeIsManual ? rawGraph.edges : graph?.edges ?? [];
  const drawerNodes = selectedNodeIsManual ? rawGraph.nodes : graph?.nodes ?? [];
  const selectNode = useCallback((node: StoryGraphNode) => {
    setCreateKind(null);
    setSelectedNodeId(node.id);
    setDetailsOpen(true);
  }, []);
  const beginCreateNode = useCallback(() => {
    setSelectedNodeId(null);
    setCreateKind(tab === "plans" ? "chapter" : tab === "foreshadowing" ? "foreshadow" : "outline");
    setDetailsOpen(true);
  }, [tab]);
  const drawerRender = useMemo(() => {
    if (!cloud.project || !detailsOpen || (!graph && !createKind)) return null;
    return (open: boolean, close: () => void) => (
      <StoryGraphNodeDrawer
        projectId={cloud.project!.id}
        open={open}
        hosted
        node={selectedNode}
        createKind={createKind}
        allNodes={drawerNodes}
        edges={drawerEdges}
        reload={cloud.reloadCloudStoryGraph}
        mutateGraph={canEditCloudGraph ? cloud.mutateCloudStoryGraph : undefined}
        readOnly={!canEditCloudGraph || (selectedNode !== null && !selectedNodeIsManual)}
        onClose={() => { close(); setDetailsOpen(false); setCreateKind(null); }}
        onSelectNode={selectNode}
        onSelectNodeId={(id) => { setCreateKind(null); setSelectedNodeId(id); }}
        onOpenReview={onOpenReview}
      />
    );
  }, [canEditCloudGraph, cloud.mutateCloudStoryGraph, cloud.project, cloud.reloadCloudStoryGraph, createKind, detailsOpen, drawerEdges, drawerNodes, graph, onOpenReview, selectNode, selectedNode, selectedNodeIsManual]);

  useEffect(() => {
    if (!detailsOpen || !drawerRender) {
      closeDrawer();
      return;
    }
    loadDrawerContent(drawerRender);
    openDrawer();
  }, [closeDrawer, detailsOpen, drawerRender, loadDrawerContent, openDrawer]);

  return (
    <div className="grid min-w-0 max-w-full gap-2 overflow-x-clip pb-24 sm:gap-3">
      {cloudPaged && graphPageQuery.isPending ? (
        <div role="status" className="xianxia-panel p-4 text-sm text-muted-foreground">
          {t("Đang tải danh sách…", "Loading the list…")}
        </div>
      ) : null}
      {cloudPaged && graphPageQuery.isError && !(graphPageQuery.error instanceof CloudApiError
        && graphPageQuery.error.status === 409 && pageCursor !== null) ? (
        <div role="alert" className="xianxia-panel p-4 text-sm text-destructive">
          {t("Không tải được danh sách, hoặc dữ liệu vừa thay đổi. Hãy tải lại từ đầu.", "Could not load the list, or the data just changed. Restart from the beginning.")}
          <button type="button" className="ml-3 underline" onClick={() => setPageState({ scope: pageScope, cursors: [null], snapshotId: null })}>
            {t("Tải lại từ đầu", "Restart")}
          </button>
        </div>
      ) : null}
      {cloudPaged && graphPageQuery.isSuccess && !graphPage?.snapshotId ? (
        <div role="status" className="xianxia-panel p-4 text-sm text-amber-ink">
          {t("Chưa có dữ liệu dàn ý/phục bút hiện hành để hiện. Hãy đồng bộ lại truyện rồi mở lại mục này.", "No current outline/foreshadowing data to show yet. Sync the story, then reopen this section.")}
        </div>
      ) : null}
      <header className="xianxia-panel flex flex-wrap items-center gap-2 px-3 py-2 sm:px-4 sm:py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="hidden h-9 w-9 shrink-0 place-items-center rounded-lg border border-indigo-300/20 bg-indigo-300/10 sm:grid"><Network className="h-4 w-4 text-indigo-200" /></div>
          <div className="min-w-0">
            <h2 className="truncate font-semibold">{copy.title}</h2>
            <p className="mt-0.5 hidden text-xs text-muted-foreground md:block">{copy.description}</p>
          </div>
        </div>
        <div className="hidden items-center gap-2 rounded-md border border-indigo-300/15 bg-indigo-300/5 px-3 py-2 text-xs text-indigo-100 lg:inline-flex">
          {cloud.dataSource === "local" ? <HardDrive className="h-3.5 w-3.5" /> : <Cloud className="h-3.5 w-3.5" />}
          {nodes.filter((node) => node.kind === graphKind).length}{" "}
          {tab === "plans"
            ? t("chương đang hiện", "chapters shown")
            : tab === "outline"
              ? t("cục dàn ý đang hiện", "outline units shown")
              : t("phục bút đang hiện", "foreshadowing entries shown")}
        </div>
        {tab === "outline" ? (
          <GraphViewModeSwitch mode={outlineMode} onChange={setOutlineMode} />
        ) : tab === "plans" ? (
          <GraphViewModeSwitch mode={chapterDisplayMode} onChange={setChapterDisplayMode} />
        ) : tab === "foreshadowing" ? (
          <GraphViewModeSwitch mode={foreshadowDisplayMode} onChange={setForeshadowDisplayMode} />
        ) : null}
        {canEditCloudGraph && (!cloudPaged || Boolean(graphPage?.snapshotId))
          && !(tab === "plans" && chapterDisplayMode === "list" && cloudPaged) ? (
          <button
            type="button"
            onClick={beginCreateNode}
            aria-label={t(`Thêm ${copy.nodeLabel}`, `Add ${copy.nodeLabel}`)}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center gap-1.5 rounded-md border border-jade/30 bg-jade/10 text-xs font-medium text-jade hover:bg-jade/15 sm:h-9 sm:w-auto sm:px-3"
          >
            <Plus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            <span className="hidden sm:inline">{t(`Thêm ${copy.nodeLabel}`, `Add ${copy.nodeLabel}`)}</span>
          </button>
        ) : null}
      </header>

      {cloudPaged && tab === "outline" && outlineMode !== "list" ? (
        <p className="rounded-md border border-border px-3 py-2 text-xs text-muted-foreground">
          {t("Đề xuất dàn ý đang chờ bạn duyệt nằm ở mục Xét duyệt.", "Outline proposals awaiting your approval live under Reviews.")}
          <button type="button" className="ml-2 underline" onClick={() => onSelectTab("reviews")}>
            {t("Mở danh sách xét duyệt", "Open reviews")}
          </button>
        </p>
      ) : null}
      {tab === "outline" && unstructuredOutlineCount > 0 ? (
        <p role="status" className="rounded-md border border-amber-300/25 bg-amber-300/5 px-3 py-2 text-xs leading-5 text-amber-100">
          {t(
            `${unstructuredOutlineCount} dàn ý cũ chưa chia thành các cục rõ ràng nên chưa hiện được theo cấp. Mở tài liệu ở phần chỉnh sửa bên dưới để bổ sung các cục dàn ý.`,
            `${unstructuredOutlineCount} legacy outline(s) are not split into clear units yet, so they cannot be shown by level. Open the document in the editor below and add its outline units.`,
          )}
        </p>
      ) : null}

      {cloudPaged && graphPageQuery.isPending ? (
        <div role="status" className="xianxia-panel p-6 text-sm text-muted-foreground">
          {tab === "outline"
            ? t("Đang tải dàn ý…", "Loading the outline…")
            : tab === "plans"
              ? t("Đang tải danh sách chương…", "Loading the chapter list…")
              : t("Đang tải phục bút…", "Loading foreshadowing…")}
        </div>
      ) : tab === "foreshadowing" && foreshadowDisplayMode === "list" ? (
        <CloudForeshadowList
          loading={cloudPaged && graphPageQuery.isPending}
          nodes={nodes}
          edges={graph?.edges ?? []}
          selectedId={selectedNodeId}
          onSelect={selectNode}
        />
      ) : tab === "plans" && chapterDisplayMode === "list" && cloudPaged && cloud.project ? (
        <CloudChapterListManager projectId={cloud.project.id} userId={cloud.session?.userId ?? null} onOpenChapter={(documentId) => { cloud.select(documentId); onSelectTab("editor", documentId); }} />
      ) : graph ? (
        tab === "outline" && outlineMode === "list" ? (
          <OutlineHierarchyList
            graph={graph}
            nodes={outlineNodes}
            edges={graph.edges}
            selectedId={selectedNodeId}
            onSelect={selectNode}
            projectId={cloud.dataSource === "cloud" ? cloud.project?.id : undefined}
            interactive
            headerAction={cloudPaged ? (
              <button
                type="button"
                onClick={() => onSelectTab("reviews")}
                aria-label={t(
                  "Đề xuất dàn ý đang chờ bạn duyệt nằm ở mục Xét duyệt. Mở danh sách xét duyệt",
                  "Outline proposals awaiting your approval live under Reviews. Open reviews",
                )}
                className="min-h-11 shrink-0 whitespace-nowrap px-1 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
              >
                <span className="sm:hidden">{t("Chờ duyệt", "Reviews")}</span>
                <span className="hidden sm:inline">{t("Đề xuất chờ duyệt", "Pending proposals")}</span>
              </button>
            ) : undefined}
          />
        ) : tab === "plans" && chapterDisplayMode === "list" ? (
          <CloudChapterPlanList
            nodes={nodes}
            selectedId={selectedNodeId}
            onSelect={selectNode}
            totalPlanNodes={Math.max(graph.linkedLists.chapterPlan?.nodeCount ?? 0, nodes.filter((node) => node.kind === "chapter").length)}
          />
        ) : (
          <StoryGraphCanvas
            nodes={nodes}
            edges={graph.edges}
            selectedId={selectedNodeId}
            onSelect={selectNode}
            preferredOrderIds={tab === "plans" ? graph.linkedLists.chapterPlan?.nodeIds ?? [] : []}
            layoutMode={tab === "outline" ? "outline-groups" : "lanes"}
            compact
          />
        )
      ) : cloudPaged && (graphPageQuery.isPending || graphPageQuery.isError) ? null : (
        <div className="grid min-h-[24rem] place-items-center rounded-xl border border-dashed border-slate-800 bg-slate-950/30 px-6 text-center text-sm text-slate-500">
          {cloud.dataSource === "local"
            ? t("Không gian làm việc cục bộ chưa có đủ dữ liệu để dựng đồ thị truyện hợp nhất.", "The Local Workspace does not yet contain enough data to build the unified story graph.")
            : t("Đám mây chưa có chương, dàn ý hoặc tuyến truyện hiện hành để dựng đồ thị truyện hợp nhất.", "Cloud has no current chapter, outline, or thread records to build the unified story graph.")}
        </div>
      )}

      {/* In chapter-list mode the manager below owns search + pagination;
          the graph cursor nav would contradict its filtered count. */}
      {cloudPaged && graphPage?.snapshotId && !(tab === "plans" && chapterDisplayMode === "list") ? (
        <nav aria-label={t("Phân trang danh sách", "List pagination")} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-xs">
          <span>{t(`Trang ${activePage.cursors.length} · đang hiện ${graphPage.nodes.length} mục`, `Page ${activePage.cursors.length} · showing ${graphPage.nodes.length} entries`)}</span>
          <div className="flex items-center gap-2">
            <button type="button" disabled={activePage.cursors.length < 2}
              className="rounded border border-border px-3 py-1.5 disabled:opacity-40"
              onClick={() => { setSelectedNodeId(null); setDetailsOpen(false); setPageState({
                ...activePage, cursors: activePage.cursors.slice(0, -1),
              }); }}>{t("Trước", "Previous")}</button>
            <button type="button" disabled={!graphPage.nextCursor}
              className="rounded border border-border px-3 py-1.5 disabled:opacity-40"
              onClick={() => { if (!graphPage.nextCursor || !graphPage.snapshotId) return;
                setSelectedNodeId(null); setDetailsOpen(false); setPageState({
                  scope: pageScope, cursors: [...activePage.cursors, graphPage.nextCursor],
                  snapshotId: graphPage.snapshotId,
                }); }}>{t("Tiếp", "Next")}</button>
          </div>
        </nav>
      ) : null}
      {cloudPaged && graphPage?.snapshotId && !(tab === "plans" && chapterDisplayMode === "list") ? (
        <p role="note" className="text-xs text-muted-foreground">
          {t("Danh sách chỉ hiện một trang mỗi lần; nội dung ở trang khác vẫn còn nguyên. Bấm Tiếp/Trước để xem thêm.", "The list shows one page at a time; entries on other pages are untouched. Use Next/Previous to see more.")}
        </p>
      ) : null}
      {tab === "outline" || tab === "plans" ? (
        <OutlineChapterWorkflowHeader mode={tab === "outline" ? "outline" : "chapters"} graph={graph} onNavigate={(action) => onSelectTab(action === "write" ? "editor" : action === "chapters" ? "plans" : "outline")} />
      ) : null}
      <CloudLocalPermissionPanel
        compact
        title={t("Chỉnh sửa cấu trúc", "Edit structure")}
        description={cloud.dataSource === "local"
          ? t("Chuyển nguồn dữ liệu sang đám mây để sửa trực tiếp các mục và liên kết. Mục lấy từ tài liệu thì sửa trong trình soạn thảo bên dưới.", "Switch the data source to Cloud to edit entries and links directly. Entries taken from documents are edited in the editor below.")
          : t("Mục và liên kết bạn thêm tay được lưu vào dữ liệu đám mây đang dùng. Muốn sửa mục lấy từ tài liệu, hãy sửa tài liệu gốc ở phần bên dưới.", "Entries and links you add by hand are saved to the Cloud data in use. To change an entry taken from a document, edit the source document below.")}
        busy={cloud.localRequesting}
        error={cloud.localError}
        localHref={cloud.localEditHref}
        localAccessAction={cloud.localAccessAction}
        rememberedWorkspaceName={cloud.activeLocalWorkspace?.manifest.name ?? cloud.rememberedLocal?.name}
        onRequest={() => void cloud.requestLocalAccess()}
      />

      {recordEditorCopy ? (
        <details key={`${cloud.project?.id ?? "none"}:${tab}`} className="rounded-md border border-border bg-card/70 p-3 sm:p-4" onToggle={(event) => { setSourceEditorOpen(event.currentTarget.open); cloud.setGraphSourceEditorOpen(event.currentTarget.open); }}>
          <summary className="cursor-pointer py-2 text-sm font-semibold text-foreground hover:text-primary">
            {t("Chỉnh sửa tài liệu nguồn và cấu trúc · mở khi cần", "Edit source documents and structure · optional")}
          </summary>
        {sourceEditorOpen ? <section className="mt-3 grid gap-3" aria-label={recordEditorCopy.ariaLabel}>
          <header className="xianxia-panel p-4">
            <h2 className="font-semibold">{recordEditorCopy.heading}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{recordEditorCopy.description}</p>
          </header>
          <CloudRecordEditor
            cloud={cloud.cloudEditor}
            resourcePickerContext={resourceExplorerEnabled && tab === "outline" && cloud.dataSource === "cloud" && cloud.project
              ? { projectId: cloud.project.id, userId: cloud.session?.userId ?? null } : undefined}
            title={recordEditorCopy.title}
            empty={recordEditorCopy.empty}
            chapterListMode={tab === "plans"}
            onCreate={canEditCloudGraph ? cloud.cloudEditor.createRecord : undefined}
            onUnsavedChange={onUnsavedChange}
          />
        </section> : null}
        </details>
      ) : null}
    </div>
  );
}

function graphNodesForTab(
  nodes: StoryGraphNode[],
  edges: Array<{ from: string; to: string }>,
  tab: StudioTab,
  chapterPlanIds: string[],
) {
  const planIds = new Set(chapterPlanIds);
  const kind = tab === "outline" ? "outline" : tab === "plans" ? "chapter" : "foreshadow";
  const primary = nodes.filter((node) =>
    tab === "outline"
      ? isCurrentOutlineNode(node) || isPendingOutlineReviewNode(node)
      : tab === "plans"
        ? node.kind === "chapter" && (planIds.has(node.id) || isExplicitManualChapterPlan(node))
        : node.kind === kind,
  );
  const limited = tab === "plans" ? primary.slice(0, 30) : primary;
  const primaryIds = new Set(limited.map((node) => node.id));
  const ids = new Set(primaryIds);
  if (tab !== "outline") {
    for (const edge of edges) {
      if (primaryIds.has(edge.from)) ids.add(edge.to);
      if (primaryIds.has(edge.to)) ids.add(edge.from);
    }
  }
  return nodes.filter((node) => ids.has(node.id));
}

function isExplicitManualChapterPlan(node: StoryGraphNode) {
  return node.kind === "chapter" &&
    !String(node.provenance?.source ?? "").startsWith("cloud-") &&
    ["PLANNED", "DRAFT_PLAN"].includes(String(node.status ?? "").toUpperCase());
}

function isPendingOutlineReviewNode(node: StoryGraphNode) {
  return node.provenance?.source === "cloud-outline-review-proposal"
    && String(node.status ?? "").toUpperCase() === "PENDING_REVIEW";
}

function graphCopy(tab: StudioTab, t: (vi: string, en: string) => string) {
  if (tab === "outline") return { title: t("Dàn ý", "Outline"), description: t("Các cục dàn ý đang dùng, kèm đề xuất đang chờ bạn duyệt nối vào cục cha của chúng.", "Outline units in use, with proposals awaiting your approval linked under their parent unit."), nodeLabel: t("cục dàn ý", "outline unit") };
  if (tab === "plans") return { title: t("Danh sách chương", "Chapter list"), description: t("Các chương hiện hành theo thứ tự đọc; bạn có thể viết tiếp từ chương trước mà không cần chờ dàn ý.", "Current chapters in reading order; you can keep writing from the previous chapter without waiting for an outline."), nodeLabel: t("chương", "chapter") };
  return { title: t("Phục bút", "Foreshadowing"), description: t("Xem danh sách phục bút hiện hành hoặc chuyển sang đồ thị nhân quả để xem liên kết.", "Browse current foreshadowing entries or switch to the causal graph to inspect links."), nodeLabel: t("phục bút", "foreshadowing entry") };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function chapterNumberOfGraphNode(node: StoryGraphNode): number | null {
  const data = node.data && typeof node.data === "object" && !Array.isArray(node.data)
    ? node.data as Record<string, unknown> : {};
  const direct = Number(data.chapter);
  if (Number.isInteger(direct) && direct > 0) return direct;
  const match = /^CHAPTER-(\d+)$/u.exec(node.id);
  const parsed = match ? Number(match[1]) : NaN;
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

// The checkpoint record (CHAPTER_STATE_TIMELINE, highest revision — the same
// selection cloudChapterTimeline makes) carries the generation its points
// were derived from: mergeChapterTimeline writes generatedAt +
// sourceKnowledgeVersion into its contentJson. Either field may be absent
// (older checkpoints); then the generation is null and the overlay omits it.
function timelineGenerationFromRecords(records: readonly WorkspaceSyncRecord[]) {
  const checkpoint = [...records]
    .filter((record) => record.subtype === "CHAPTER_STATE_TIMELINE" && !record.deleted)
    .sort((a, b) => (b.revision ?? 0) - (a.revision ?? 0))[0]?.contentJson;
  if (!checkpoint || typeof checkpoint !== "object" || Array.isArray(checkpoint)) return null;
  const content = checkpoint as Record<string, unknown>;
  const generatedAt = typeof content.generatedAt === "string" && content.generatedAt.trim()
    ? content.generatedAt : null;
  const sourceKnowledgeVersion = typeof content.sourceKnowledgeVersion === "string"
    || typeof content.sourceKnowledgeVersion === "number"
    ? content.sourceKnowledgeVersion : null;
  if (generatedAt === null && sourceKnowledgeVersion === null) return null;
  return { timelineGeneratedAt: generatedAt, sourceKnowledgeVersion };
}

function cloudGraphRecordEditorCopy(tab: StudioTab, t: (vi: string, en: string) => string) {
  if (tab === "outline") return {
    ariaLabel: t("Trình sửa nội dung dàn ý trên Cloud", "Cloud outline content editor"),
    heading: t("Chỉnh sửa nội dung dàn ý", "Edit outline content"),
    description: t("Chọn tài liệu dàn ý đang lưu trên NovelOS Cloud, sửa Markdown và lưu trực tiếp. Bản sửa đổi/version guard vẫn được áp dụng.", "Choose an outline document stored in NovelOS Cloud, edit its Markdown, and save directly. Revision and version guards remain enforced."),
    title: t("Tài liệu dàn ý trên Cloud", "Cloud outline documents"),
    empty: t("NovelOS Cloud chưa có tài liệu dàn ý để sửa.", "NovelOS Cloud has no outline documents to edit."),
  };
  if (tab === "plans") return {
    ariaLabel: t("Trình sửa nội dung danh sách chương trên Cloud", "Cloud chapter-plan content editor"),
    heading: t("Chỉnh sửa nội dung kế hoạch chương", "Edit chapter-plan content"),
    description: t("Chọn tài liệu kế hoạch chương đang lưu trên NovelOS Cloud để sửa Markdown. Lưu sẽ cập nhật bản ghi Cloud có version guard, không duyệt hay xuất bản chương.", "Choose a chapter-plan document stored in NovelOS Cloud to edit its Markdown. Saving updates the version-guarded Cloud record; it does not approve or publish chapters."),
    title: t("Tài liệu kế hoạch chương trên Cloud", "Cloud chapter-plan documents"),
    empty: t("NovelOS Cloud chưa có tài liệu kế hoạch chương để sửa.", "NovelOS Cloud has no chapter-plan documents to edit."),
  };
  if (tab === "foreshadowing") return {
    ariaLabel: t("Trình sửa nội dung phục bút trên Cloud", "Cloud foreshadowing content editor"),
    heading: t("Chỉnh sửa nội dung phục bút", "Edit foreshadowing content"),
    description: t("Chọn tài liệu phục bút đang lưu trên NovelOS Cloud để sửa Markdown. Danh sách và đồ thị được cập nhật từ dữ liệu sau khi lưu.", "Choose a foreshadowing document stored in NovelOS Cloud to edit its Markdown. The list and graph update from the saved data."),
    title: t("Tài liệu phục bút trên Cloud", "Cloud foreshadowing documents"),
    empty: t("NovelOS Cloud chưa có tài liệu phục bút để sửa.", "NovelOS Cloud has no foreshadowing documents to edit."),
  };
  return null;
}
