import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { Orbit } from "lucide-react";
import { cloudChapterTimeline, type CloudTimelineWindowPoint } from "@/modules/cloud-workspace/domain/cloud-chapter-timeline";
import type { useCloudWorkspaceController } from "@/modules/cloud-workspace/presentation/hooks/useCloudWorkspaceController";
import { cloudWorkspaceRecordPageQuery, cloudWorkspaceStoryGraphQuery } from "@/modules/cloud-workspace/queries/cloud-workspace.queries";
import { cloudWorkspaceService } from "@/modules/cloud-workspace/services/cloud-workspace.service";
import { projectChapterTimelineGraph } from "@/modules/studio/domain/chapter-projection-graph";
import type { StoryGraphEdge, StoryGraphNode, StoryGraphView } from "@/modules/studio/domain/studio.types";
import { StoryGraphCanvas } from "@/modules/studio/presentation/components/graph/organisms/StoryGraphCanvas";
import type { StoryNodePosition } from "@/modules/studio/presentation/components/graph/layout/buildOutlineGroupedPositions";
import type { CloudRecordPage, WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";

const EMPTY_GRAPH: StoryGraphView = {
  schemaVersion: "1.0", generatedAt: null, status: "current", nodes: [], edges: [], issues: [],
  counts: { nodes: 0, edges: 0, sourceNodes: 0, outlineNodes: 0, chapterNodes: 0,
    foreshadowNodes: 0, canonLikeNodes: 0, criticalIssues: 0, warnings: 0 },
  coverage: { indexedSourceFiles: 0, sourceNodes: 0, ungraphedSourceFiles: [], pendingSemanticMigrations: [] },
  linkedLists: { outline: [], chapter: { nodeCount: 0, headIds: [], tailIds: [], nodeIds: [] } },
};

const INACTIVE_STATUSES = new Set(["ARCHIVED", "DELETED", "DEPRECATED", "SUPERSEDED"]);
function contextMetadataRecords(page: CloudRecordPage | undefined): WorkspaceSyncRecord[] {
  return (page?.items ?? []).map((record) => ({
    ...record,
    contentMd: "",
    contentJson: null,
    contentHash: "",
    chapterNumber: record.chapterNumber ?? undefined,
    versionId: record.versionId ?? undefined,
    versionKind: record.versionKind ?? undefined,
    versionNumber: record.versionNumber ?? undefined,
  }));
}

function currentChapterGraph(point: CloudTimelineWindowPoint, records: WorkspaceSyncRecord[], worldGraph: StoryGraphView | null) {
  const graph = projectChapterTimelineGraph(EMPTY_GRAPH,
    [point] as Parameters<typeof projectChapterTimelineGraph>[1]);
  const chapter = graph.nodes.find((node) => node.kind === "chapter");
  const projections = graph.nodes.filter((node) => node.kind === "character-projection");
  const sourceNodes = (worldGraph?.nodes ?? []).filter((node) =>
    !INACTIVE_STATUSES.has(node.status.toUpperCase()));
  const epochs = sourceNodes.filter((node) => node.subtype === "world-epoch");
  const chapterNodeIds = new Set(sourceNodes.filter((node) => node.kind === "chapter"
    && nodeChapter(node) === point.chapter).map((node) => node.id));
  const outlineIds = new Set(sourceNodes.filter((node) => node.kind === "outline"
    && nodeChapter(node) === point.chapter).map((node) => node.id));
  for (const edge of worldGraph?.edges ?? []) {
    if (edge.kind === "realized_by" && chapterNodeIds.has(edge.to)) outlineIds.add(edge.from);
  }
  const linkedEpochId = (worldGraph?.edges ?? []).find((edge) =>
    edge.kind === "outline_occurs_in_epoch" && outlineIds.has(edge.from))?.to;
  const linkedEpoch = epochs.find((node) => node.id === linkedEpochId);
  const currentEpoch = linkedEpoch ?? epochs.find((node) => node.status.toUpperCase() === "CURRENT")
    ?? [...epochs].sort((a, b) => epochOrder(b) - epochOrder(a))[0];
  let visibleEpochs: StoryGraphNode[] = [];
  if (currentEpoch) {
    const previousId = worldGraph?.edges.find((edge) => edge.kind === "world_epoch_next"
      && edge.to === currentEpoch.id)?.from;
    const nextId = worldGraph?.edges.find((edge) => edge.kind === "world_epoch_next"
      && edge.from === currentEpoch.id)?.to;
    visibleEpochs = [previousId, currentEpoch.id, nextId]
      .map((id) => epochs.find((node) => node.id === id))
      .filter((node): node is StoryGraphNode => Boolean(node));
  }
  const visibleEpochIds = new Set(visibleEpochs.map((node) => node.id));
  const eventIds = new Set((worldGraph?.edges ?? [])
    .filter((edge) => edge.kind === "world_event_occurs_in_epoch" && visibleEpochIds.has(edge.to))
    .map((edge) => edge.from));
  const events = sourceNodes.filter((node) => node.subtype === "world-event"
    && (!visibleEpochs.length || eventIds.has(node.id))).slice(0, 4);
  const representedRefs = new Set([...visibleEpochs, ...events]
    .map((node) => node.provenance?.sourceFile ?? (node.data && typeof node.data === "object" && !Array.isArray(node.data) ? node.data.sourceRef : null))
    .filter((value): value is string => typeof value === "string"));
  const timelineRecords = records.filter((record) => !record.deleted && record.subtype === "TIMELINE"
    && !INACTIVE_STATUSES.has(record.status.toUpperCase()) && !representedRefs.has(record.sourceRef)).slice(0, 4);
  const worldRecords = visibleEpochs.length ? [] : records.filter((record) => !record.deleted
    && (record.subtype === "WORLD" || record.sourceRef.toLowerCase().startsWith("worlds/"))
    && !INACTIVE_STATUSES.has(record.status.toUpperCase()) && !representedRefs.has(record.sourceRef)).slice(0, 3);
  const recordNodes: StoryGraphNode[] = [...timelineRecords, ...worldRecords].map((record) => ({
    id: `overview-record:${record.syncId}`,
    kind: record.subtype === "TIMELINE" ? "timeline" : "world",
    subtype: record.subtype,
    label: record.title,
    status: record.status,
    provenance: { source: "workspace-record", syncId: record.syncId, sourceFile: record.sourceRef },
    data: { sourceRef: record.sourceRef },
  }));
  const contextNodes = [...visibleEpochs, ...events, ...recordNodes];
  const contextIds = new Set(contextNodes.map((node) => node.id));
  const worldEdges = (worldGraph?.edges ?? []).filter((edge) => contextIds.has(edge.from) && contextIds.has(edge.to));
  const recordIds = new Set(recordNodes.map((node) => node.id));
  const contextEdges: StoryGraphEdge[] = chapter ? contextNodes
    .filter((node) => node.id === currentEpoch?.id || recordIds.has(node.id)
      || !visibleEpochs.length && node.subtype === "world-event")
    .map((node) => ({
      id: `overview-context:${chapter.id}:${node.id}`,
      kind: node.id === linkedEpoch?.id ? "chapter_world_epoch" : "project_context",
      from: chapter.id,
      to: node.id,
      scope: "project",
      role: "context",
    })) : [];
  const related = [...contextNodes, ...projections];
  const positions = new Map<string, StoryNodePosition>();
  if (chapter) positions.set(chapter.id, { x: 0, y: 0 });
  const radius = Math.max(340, Math.ceil(related.length / 7) * 245);
  related.forEach((node, index) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * index) / related.length;
    positions.set(node.id, {
      x: Math.round(Math.cos(angle) * radius + 30),
      y: Math.round(Math.sin(angle) * radius + 10),
    });
  });
  return {
    chapter,
    nodes: chapter ? [chapter, ...related] : [],
    edges: [...graph.edges.filter((edge) => edge.kind === "projection_at_chapter"), ...worldEdges, ...contextEdges],
    positions,
  };
}

function epochOrder(node: StoryGraphNode) {
  const data = node.data;
  const value = data && typeof data === "object" && !Array.isArray(data) ? Number(data.order) : 0;
  return Number.isFinite(value) ? value : 0;
}

function nodeChapter(node: StoryGraphNode) {
  const data = node.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const value = Number(data.chapter ?? data.chapterNumber);
  return Number.isInteger(value) && value > 0 ? value : null;
}

export function CloudProjectOverview({
  cloud,
  onOpenRecord,
}: {
  cloud: ReturnType<typeof useCloudWorkspaceController>;
  onOpenRecord: (syncId: string) => void;
}) {
  const { t } = useUiLanguage();
  const projectId = cloud.project!.id;
  const userId = cloud.session?.userId ?? null;
  const isLocal = cloud.dataSource === "local";
  const localRecords = useMemo(() => isLocal && cloud.view
    ? [...cloud.view.records, ...cloud.view.chapterRawRecords, ...cloud.view.chapterApprovedRecords]
    : [], [cloud.view, isLocal]);
  // World context needs titles/source references, never every manuscript body.
  const timelineSources = useQuery(cloudWorkspaceRecordPageQuery(userId, projectId, "DOCUMENT", "TIMELINE", "", null, undefined, 20, !isLocal));
  const worldSources = useQuery(cloudWorkspaceRecordPageQuery(userId, projectId, "DOCUMENT", "WORLD", "", null, undefined, 20, !isLocal));
  const worldEntities = useQuery(cloudWorkspaceRecordPageQuery(userId, projectId, "ENTITY", "WORLD", "", null, undefined, 20, !isLocal));
  const locationEntities = useQuery(cloudWorkspaceRecordPageQuery(userId, projectId, "ENTITY", "LOCATION", "", null, undefined, 20, !isLocal));
  const storyGraph = useQuery(cloudWorkspaceStoryGraphQuery(userId, projectId, !isLocal));
  const cloudRecords = useMemo(() => [
    ...contextMetadataRecords(timelineSources.data),
    ...contextMetadataRecords(worldSources.data),
    ...contextMetadataRecords(worldEntities.data),
    ...contextMetadataRecords(locationEntities.data),
  ], [timelineSources.data, worldSources.data, worldEntities.data, locationEntities.data]);
  const records = isLocal ? localRecords : cloudRecords;
  const contextPending = timelineSources.isPending || worldSources.isPending || worldEntities.isPending || locationEntities.isPending;
  const contextError = timelineSources.isError || worldSources.isError || worldEntities.isError || locationEntities.isError;
  function refetchContext() {
    void timelineSources.refetch();
    void worldSources.refetch();
    void worldEntities.refetch();
    void locationEntities.refetch();
  }
  const worldGraph = isLocal ? cloud.storyGraph : storyGraph.data ?? null;
  const localTimeline = useMemo(() => cloudChapterTimeline(localRecords), [localRecords]);
  const page = useQuery({
    queryKey: ["cloud-workspace", "chapter-timeline", userId, projectId, "overview"],
    queryFn: () => cloudWorkspaceService.timelinePage(projectId),
    enabled: Boolean(userId && projectId && !isLocal),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const localCurrent = localTimeline.points.find((point) => point.isCurrent)
    ?? localTimeline.points.at(-1) ?? null;
  const localManuscript = localRecords.find((record) => record.subtype === "CHAPTER"
    && (record.cloudId ?? record.syncId) === localCurrent?.chapterId);
  const current: CloudTimelineWindowPoint | null = isLocal
    ? localCurrent ? { ...localCurrent, manuscriptSyncId: localManuscript?.syncId ?? null } : null
    : page.data?.points.find((point) => point.isCurrent) ?? page.data?.points[0] ?? null;
  const detail = useQuery({
    queryKey: ["cloud-workspace", "chapter-timeline", userId, projectId, "detail", current?.chapter],
    queryFn: () => cloudWorkspaceService.timelineDetail(projectId, current!.chapter),
    enabled: Boolean(userId && projectId && current && !isLocal),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
  const detailPoint = detail.data?.point;
  const point = !isLocal && detailPoint?.chapter === current?.chapter ? detailPoint : current;
  const profiles = isLocal
    ? localRecords.filter((record) => record.subtype === "CHARACTER_REFERENCE" && !record.deleted)
      .map((record) => ({ id: record.cloudId ?? record.syncId, syncId: record.syncId,
        title: record.title, sourceRef: record.sourceRef }))
    : detail.data?.profiles ?? [];
  const graph = useMemo(() => point ? currentChapterGraph(point, records, worldGraph) : null,
    [point, records, worldGraph]);

  if (isLocal && cloud.contentLoading || !isLocal && page.isPending) return <p role="status" className="xianxia-panel p-6 text-sm text-muted-foreground">{t("Đang tải dòng thời gian…", "Loading timeline…")}</p>;
  if (isLocal && cloud.error) return <p role="alert" className="xianxia-panel p-6 text-sm text-amber-200">{cloud.error}</p>;
  if (!isLocal && page.isError) return <p role="alert" className="xianxia-panel p-6 text-sm text-amber-200">{t("Không tải được dòng thời gian.", "Could not load the timeline.")} <button type="button" className="underline" onClick={() => void page.refetch()}>{t("Thử lại", "Retry")}</button></p>;
  if (!current || !graph?.chapter) return <p className="xianxia-panel p-6 text-sm text-muted-foreground">{t("Chưa có chương để hiển thị trên dòng thời gian.", "No chapters are available for the timeline.")}</p>;

  return <section aria-label={t("Dòng thời gian chương hiện tại", "Current chapter timeline")} className="grid gap-4">
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="editorial-kicker text-jade">{t("Dòng thời gian thế giới", "World Timeline")}</div>
        <h2 className="mt-2 flex items-center gap-2 text-xl font-semibold text-foreground sm:text-2xl">
          <Orbit className="h-5 w-5 text-jade" aria-hidden="true" />
          {current.isCurrent
            ? t(`Chương ${current.chapter} đang Active`, `Chapter ${current.chapter} is Active`)
            : t(`Chương ${current.chapter} dự kiến`, `Planned chapter ${current.chapter}`)}
        </h2>
      </div>
      {!isLocal && (detail.isPending || contextPending || storyGraph.isPending) ? <span role="status" className="text-xs text-muted-foreground">{t("Đang tải bối cảnh dự án…", "Loading project context…")}</span> : null}
      {!isLocal && (detail.isError || contextError || storyGraph.isError) ? <span role="alert" className="text-xs text-amber-200">{t("Chưa tải đủ bối cảnh dự án.", "Could not load all project context.")} <button type="button" className="underline" onClick={() => { void detail.refetch(); refetchContext(); void storyGraph.refetch(); }}>{t("Thử lại", "Retry")}</button></span> : null}
    </header>
    <StoryGraphCanvas
      key={`${current.chapter}:${graph.nodes.map((node) => node.id).join("|")}`}
      nodes={graph.nodes}
      edges={graph.edges}
      positionById={graph.positions}
      selectedId={graph.chapter.id}
      centerSelected
      minimal
      onSelect={(node) => {
        if (node.kind === "chapter" && point?.manuscriptSyncId) onOpenRecord(point.manuscriptSyncId);
        if (node.kind === "character-projection") {
          const projection = point?.projections.find((row) => `projection:${row.id}` === node.id);
          const profile = profiles.find((row) => row.id === projection?.characterId
            || Boolean(projection?.characterSourcePath && row.sourceRef === projection.characterSourcePath));
          if (profile) onOpenRecord(profile.syncId);
        }
        if (node.provenance?.source === "workspace-record" && typeof node.provenance.syncId === "string") {
          onOpenRecord(node.provenance.syncId);
        }
        if (node.subtype === "world-epoch" || node.subtype === "world-event") {
          const sourceRef = node.provenance?.sourceFile;
          const source = records.find((record) => !record.deleted && record.sourceRef === sourceRef);
          if (source) onOpenRecord(source.syncId);
        }
      }}
    />
    {(isLocal || detail.isSuccess && !contextPending && !contextError && storyGraph.isSuccess) && graph.nodes.length === 1
      ? <p className="text-center text-sm text-muted-foreground">{t("Chưa có mốc World Timeline, bản ghi thế giới hoặc hình chiếu nhân vật liên quan trong workspace này.", "This workspace has no World Timeline milestones, world records, or related character projections yet.")}</p>
      : null}
  </section>;
}
