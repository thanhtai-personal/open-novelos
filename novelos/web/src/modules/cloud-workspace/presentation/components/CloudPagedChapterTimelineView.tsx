import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { MapPin, Orbit, Users } from "lucide-react";
import type { CloudTimelineProfile, CloudTimelineWindowPoint } from "@/modules/cloud-workspace/domain/cloud-chapter-timeline";
import { cloudWorkspaceService } from "@/modules/cloud-workspace/services/cloud-workspace.service";
import { projectChapterTimelineGraph } from "@/modules/studio/domain/chapter-projection-graph";
import { StoryGraphCanvas } from "@/modules/studio/presentation/components/graph/organisms/StoryGraphCanvas";
import type { StoryGraphView } from "@/modules/studio/domain/studio.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";

const PAGE_SIZE = 40;

export function CloudPagedChapterTimelineView({
  projectId, userId, onOpenRecord,
}: {
  projectId: string;
  userId: string | null;
  onOpenRecord: (syncId: string) => void;
}) {
  const { t } = useUiLanguage();
  const [selectedChapter, setSelectedChapter] = useState<number | null>(null);
  const [showConnections, setShowConnections] = useState(false);
  const pages = useInfiniteQuery({
    queryKey: ["cloud-workspace", "chapter-timeline", userId, projectId],
    queryFn: ({ pageParam }) => cloudWorkspaceService.timelinePage(projectId, pageParam),
    initialPageParam: null as number | null,
    getNextPageParam: (lastPage) => lastPage.nextBeforeChapter ?? undefined,
    enabled: Boolean(userId && projectId),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const points = useMemo(
    () => (pages.data?.pages.flatMap((page) => page.points) ?? []).sort((a, b) => a.chapter - b.chapter),
    [pages.data],
  );
  const latestChapter = pages.data?.pages[0]?.latestChapter ?? 0;
  const fallback = points.find((point) => point.isCurrent) ?? points[0] ?? null;
  const activeChapter = selectedChapter !== null && points.some((point) => point.chapter === selectedChapter)
    ? selectedChapter : fallback?.chapter ?? null;
  const detail = useQuery({
    queryKey: ["cloud-workspace", "chapter-timeline", userId, projectId, "detail", activeChapter],
    queryFn: () => cloudWorkspaceService.timelineDetail(projectId, activeChapter!),
    enabled: Boolean(userId && projectId && activeChapter !== null),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const pagePoint = points.find((point) => point.chapter === activeChapter);
  const selected: CloudTimelineWindowPoint | null = detail.data?.point?.chapter === activeChapter
    ? detail.data.point : pagePoint ?? null;
  const profiles: CloudTimelineProfile[] = detail.data?.point?.chapter === activeChapter
    ? detail.data.profiles : [];
  const detailReady = detail.data?.point?.chapter === activeChapter && !detail.isFetching;

  const graph = useMemo(() => {
    if (!showConnections || !detailReady || !selected?.projections.length) return null;
    const base: StoryGraphView = {
      schemaVersion: "1.0", generatedAt: null, status: "current", nodes: [], edges: [], issues: [],
      counts: { nodes: 0, edges: 0, sourceNodes: 0, outlineNodes: 0, chapterNodes: 0,
        foreshadowNodes: 0, canonLikeNodes: 0, criticalIssues: 0, warnings: 0 },
      coverage: { indexedSourceFiles: 0, sourceNodes: 0, ungraphedSourceFiles: [], pendingSemanticMigrations: [] },
      linkedLists: { outline: [], chapter: { nodeCount: 0, headIds: [], tailIds: [], nodeIds: [] } },
    };
    return projectChapterTimelineGraph(base, [selected] as Parameters<typeof projectChapterTimelineGraph>[1],
      profiles.map((profile) => ({ id: profile.id, label: profile.title, sourcePath: profile.sourceRef })));
  }, [detailReady, profiles, selected, showConnections]);
  const selectedProjectionIds = new Set((selected?.projections ?? []).map((projection) => `projection:${projection.id}`));
  const connectionEdges = graph?.edges.filter((edge) => selectedProjectionIds.has(edge.from)) ?? [];
  const connectionNodeIds = new Set([...selectedProjectionIds, ...connectionEdges.flatMap((edge) => [edge.from, edge.to])]);
  const connectionNodes = graph?.nodes.filter((node) => connectionNodeIds.has(node.id)) ?? [];

  if (pages.isPending) return <div role="status" className="xianxia-panel p-6 text-sm text-muted-foreground">{t("Đang tải cửa sổ chương từ Cloud…", "Loading chapter window from Cloud…")}</div>;
  if (pages.isError) return <div role="alert" className="xianxia-panel grid gap-3 p-6 text-sm text-amber-200">{t("Không tải được dòng thời gian Cloud.", "Could not load the Cloud timeline.")} {pages.error.message}<button className="justify-self-start underline" onClick={() => void pages.refetch()}>{t("Thử lại", "Retry")}</button></div>;
  if (!points.length) return <div className="xianxia-panel p-6 text-sm text-muted-foreground">{t("Chưa có chương để lập dòng thời gian.", "No chapters are available for the timeline.")}</div>;

  return <section className="xianxia-panel grid gap-4 p-4 sm:p-5" aria-label={t("Dòng thời gian chương", "Chapter timeline")}>
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="editorial-kicker text-jade">{t("Hiện tại thế giới", "Story present")}</div>
        <h2 className="mt-1 flex items-center gap-2 text-lg font-semibold text-foreground"><Orbit className="h-5 w-5 text-jade" />{latestChapter ? t(`Đang viết tới chương ${latestChapter}`, `Writing has reached chapter ${latestChapter}`) : t("Chưa có chương đã viết", "No written chapter yet")}</h2>
        <p className="mt-1 text-xs text-muted-foreground">{t("Mỗi chương hiện tiêu đề và trạng thái; bấm một chương để xem nhân vật ở cuối chương đó. Chương cũ hơn tải thêm bằng nút bên dưới danh sách.", "Each chapter shows its title and status; select one to see its characters at chapter end. Load older chapters with the button below the list.")}</p>
      </div>
      <span className="border border-jade/25 bg-jade/[.06] px-2 py-1 text-[11px] text-jade">{t(`Đang hiện ${points.length} chương${latestChapter ? `, mới nhất là chương ${latestChapter}` : ""}${pages.hasNextPage ? " · còn chương cũ hơn chưa tải" : ""}`, `Showing ${points.length} chapters${latestChapter ? `, latest is chapter ${latestChapter}` : ""}${pages.hasNextPage ? " · older chapters not loaded yet" : ""}`)}</span>
    </header>
    <nav className="flex gap-2 overflow-x-auto pb-1" aria-label={t("Chọn chương trên timeline", "Select a timeline chapter")}>
      {points.map((point) => <button key={point.chapter} type="button" onClick={() => { setSelectedChapter(point.chapter); setShowConnections(false); }} aria-current={point.isCurrent ? "step" : undefined} className={`w-44 shrink-0 rounded-md border px-3 py-2 text-left text-xs ${activeChapter === point.chapter ? "border-jade/50 bg-jade/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}>
        <span className="block font-mono">{t(`Chương ${point.chapter}`, `Chapter ${point.chapter}`)}</span>
        <span className="mt-1 block truncate text-[11px]">{point.title && point.title !== t(`Chương ${point.chapter}`, `Chapter ${point.chapter}`) ? point.title : t("Chưa đặt tiêu đề", "No title yet")}</span>
        <span className="mt-0.5 block text-[11px]">{point.isCurrent ? t("Chương hiện tại", "Current chapter") : point.sourceStatus === "planned" ? t("Chưa viết", "Planned") : point.sourceStatus === "raw" ? t("Bản thô", "Raw draft") : point.sourceStatus === "approved" ? t("Đã duyệt", "Approved") : t("Đã viết", "Written")}</span>
      </button>)}
    </nav>
    {pages.hasNextPage ? <button type="button" disabled={pages.isFetchingNextPage} onClick={() => void pages.fetchNextPage()} className="justify-self-start rounded-md border border-border px-3 py-2 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50">{pages.isFetchingNextPage ? t("Đang tải…", "Loading…") : t(`Tải thêm ${PAGE_SIZE} chương cũ`, `Load ${PAGE_SIZE} older chapters`)}</button> : null}
    {pages.isFetchNextPageError ? <p role="alert" className="text-xs text-amber-200">{t("Không tải được trang kế tiếp. Bấm tải lại để thử.", "The next page failed to load. Retry to continue.")}</p> : null}
    {selected ? <div className="border-t border-border pt-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">{selected.title}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{t("Trạng thái thế giới sau chương này", "World state after this chapter")}: {selected.sourceStatus === "planned" ? t("Chưa viết", "Planned") : selected.projectionStatus === "current" ? t("Có thể dùng cho chương kế", "Ready for next chapter") : selected.projectionStatus === "stale" ? t("Cần dựng lại", "Needs rebuild") : selected.projectionStatus === "failed" ? t("Cần rà soát nhân vật", "Character review needed") : t("Chưa xác định", "Not determined yet")}</p>
          {(selected.sourceVersionDiffers || selected.sourceHashDiffers) ? <p className="mt-1 text-[11px] text-muted-foreground">{t("Trạng thái này được xác nhận từ bản chính văn trước; chính văn đã thay đổi từ đó. Chỉ cập nhật khi bạn yêu cầu rõ.", "This state was confirmed from an earlier manuscript; the manuscript has changed since. Refresh only on your explicit request.")}</p> : null}
        </div>
        {selected.manuscriptSyncId ? <button type="button" onClick={() => onOpenRecord(selected.manuscriptSyncId!)} className="text-xs text-jade hover:underline">{t("Mở chính văn", "Open manuscript")}</button> : null}
      </div>
      {detail.isPending || detail.isFetching ? <p role="status" className="mt-3 text-xs text-muted-foreground">{t("Đang tải hình chiếu của chương…", "Loading projections for this chapter…")}</p> : null}
      {detail.isError ? <p role="alert" className="mt-3 text-xs text-amber-200">{t("Không tải được hình chiếu.", "Could not load projections.")} <button className="underline" onClick={() => void detail.refetch()}>{t("Thử lại", "Retry")}</button></p> : null}
      {detailReady && selected.unresolvedCharacters.length > 0 ? <p className="mt-3 text-xs text-amber-200">{t("Chưa nối được hồ sơ", "Unresolved profiles")}: {selected.unresolvedCharacters.join(", ")}</p> : null}
      {detailReady && selected.unresolvedCorrections.length > 0 ? <p className="mt-3 text-xs text-amber-200">{t("Bản sửa cần đối chiếu lại", "Corrections need review")}: {selected.unresolvedCorrections.join(", ")}</p> : null}
      {detailReady && selectedProjectionIds.size > 0 ? <div className="mt-3">
        <button type="button" onClick={() => setShowConnections((value) => !value)} aria-expanded={showConnections} className="rounded-md border border-jade/30 px-3 py-2 text-xs text-jade hover:bg-jade/10">{showConnections ? t("Ẩn liên kết hình chiếu", "Hide projection connections") : t("Xem liên kết hình chiếu", "View projection connections")}</button>
        {showConnections ? <div className="mt-3"><StoryGraphCanvas nodes={connectionNodes} edges={connectionEdges} compact onSelect={(node) => {
          const profileId = node.kind === "character" && node.data && typeof node.data === "object" && !Array.isArray(node.data) ? node.data.profileId : null;
          const profile = profiles.find((row) => row.id === profileId || node.provenance.sourceFile === row.sourceRef);
          if (profile) onOpenRecord(profile.syncId);
          else if (node.kind === "chapter" && selected.manuscriptSyncId) onOpenRecord(selected.manuscriptSyncId);
        }} /></div> : null}
      </div> : null}
      {detailReady && selected.projections.length > 0 ? <div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{selected.projections.map((projection) => {
        const profile = profiles.find((row) => row.id === projection.characterId || Boolean(projection.characterSourcePath && row.sourceRef === projection.characterSourcePath));
        const state = projection.stateAfterChapter ?? {};
        const evidence = projection.evidence?.[0];
        const sourceVersion = projection.chapterVersionId ?? projection.sourceHash;
        return <article key={projection.id} className="rounded-md border border-border bg-background/40 p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground"><Users className="h-3.5 w-3.5 text-jade" />{projection.name || profile?.title || projection.characterId}</div>
          {projection.stale ? <p className="mt-1 text-[11px] text-amber-200">{t("Bản chiếu đã cũ", "Projection is stale")}</p> : null}
          {projection.relevance ? <p className="mt-1 text-[11px] text-muted-foreground">{projection.relevance === "appears" ? t("Xuất hiện trong chương", "Appears in chapter") : projection.relevance === "state_changed_off_page" ? t("Trạng thái đổi ngoài trang", "State changed off page") : t("Được nhắc đến có liên quan", "Plot relevant reference")}</p> : null}
          {state.cultivation ? <p className="mt-2 text-xs text-muted-foreground">{t("Cấp độ", "Level")}: {String(state.cultivation)}</p> : null}
          {state.location ? <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{String(state.location)}</p> : null}
          {state.currentActivity ? <p className="mt-1 text-xs text-muted-foreground">{t("Đang làm", "Current activity")}: {String(state.currentActivity)}</p> : null}
          {state.condition ? <p className="mt-1 text-xs text-muted-foreground">{t("Tình trạng", "Condition")}: {String(state.condition)}</p> : null}
          {evidence ? <p className="mt-2 border-l border-jade/30 pl-2 text-[11px] leading-5 text-muted-foreground">{t("Bằng chứng", "Evidence")}: {evidence.excerptOrRange || evidence.sourceRef || t("Chưa có trích đoạn", "No excerpt")}</p> : null}
          {sourceVersion ? <p className="mt-1 font-mono text-[10px] text-muted-foreground">{t("Phiên bản nguồn", "Source version")}: {sourceVersion.slice(0, 12)}</p> : null}
          {projection.reviewStatus === "author_confirmed" ? <p className="mt-1 text-[11px] text-jade">{t("Tác giả đã xác nhận", "Author confirmed")}</p> : null}
          {profile ? <button type="button" onClick={() => onOpenRecord(profile.syncId)} className="mt-2 text-[11px] text-jade hover:underline">{t("Mở hồ sơ gốc", "Open character profile")}</button> : null}
        </article>;
      })}</div> : detailReady ? <p className="mt-4 text-xs text-muted-foreground">{selected.sourceStatus === "planned" ? t("Chưa có chính văn.", "No manuscript yet.") : t("Chưa có hình chiếu nhân vật được xác định cho chương này.", "No character projections have been determined for this chapter.")}</p> : null}
    </div> : null}
  </section>;
}
