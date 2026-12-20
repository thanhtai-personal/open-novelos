import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { resolveCloudLocalAccess } from "@/modules/cloud-workspace/domain/cloud-local-access-policy.mjs";
import { cloudStudioCapability, cloudTabNeedsWorkspaceSnapshot, cloudTabNeedsLocalWorkspaceRecords, hasAuthorChapterWorking, recordsForCloudStudioTab } from "@/modules/cloud-workspace/domain/cloud-studio-capabilities.mjs";
import {
  buildCloudWorkspaceView,
  selectCloudWorkspaceRecord,
} from "@/modules/cloud-workspace/domain/cloud-workspace-view.mjs";
import { cloudProjectSyncHref, preferredLocalProject } from "@/modules/cloud-workspace/domain/workspace-mode.mjs";
import {
  cloudWorkspaceSnapshotQuery,
  cloudWorkspaceRecordPageQuery,
  cloudWorkspaceRecordDetailQuery,
  cloudWorkspaceRecordStatsQuery,
  cloudWorkspaceRecordIndexQuery,
  cloudWorkspaceResourceExplorerPageQuery,
  cloudWorkspaceStoryGraphQuery,
  cloudWorkspaceQueryKeys,
} from "@/modules/cloud-workspace/queries/cloud-workspace.queries";
import { cloudWorkspaceListQuery, workspaceSyncQueryKeys } from "@/modules/workspace-sync/queries/workspace-sync.queries";
import { LOCAL_WORKSPACE_CHANGED_EVENT, workspaceConnectionService } from "@/modules/workspace-sync/services/workspace-connection.service";
import { rememberedWorkspaceForProject } from "@/modules/workspace-sync/domain/workspace-restore-policy.mjs";
import { resolveWorkspaceDataSource, shouldLoadCloudWorkspaceContent } from "@/modules/workspace-sync/domain/workspace-source-policy.mjs";
import { CLOUD_SNAPSHOT_STALE_TIME_MS } from "@/modules/workspace-sync/domain/cloud-snapshot-cache-policy.mjs";
import type { CloudBrowseRecordType, RecentLocalWorkspace, SyncRegistry, WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { useWorkspaceSourcePreference } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSourcePreference";
import type { WorkspaceRestoreIssue } from "@/modules/workspace-sync/domain/workspace-session-restore.mjs";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";
import { projectDestinationForStudioTab, projectDestinationHref } from "@/modules/studio/domain/studio-navigation-layout.mjs";
import { projectsQuery } from "@/modules/studio/queries/studio.queries";
import { useBrowserSession } from "@/modules/auth/presentation/hooks/useBrowserSession";
import { useCloudWorkspaceRecordSave, type LibraryRecordKind } from "@/modules/cloud-workspace/presentation/hooks/useCloudWorkspaceRecordSave";
import { editableCloudRecordContent, isCloudRecordEditDirty } from "@/modules/cloud-workspace/domain/cloud-record-edit.mjs";
import { cloudWorkspaceService } from "@/modules/cloud-workspace/services/cloud-workspace.service";
import { CloudApiError } from "@/modules/workspace-sync/domain/cloud-api-error";
import { cloudMutationCacheScope } from "@/modules/cloud-workspace/domain/cloud-record-cache-policy.mjs";
import { pageCursorsForScope, shouldRefreshCloudDraft } from "@/modules/cloud-workspace/domain/cloud-record-page-state.mjs";
import { resourceExplorerEnabled, resourceSourceFormat, type ResourceExplorerSearch } from "@/modules/cloud-workspace/domain/resource-explorer-config";
import { resourceSearchMatches } from "@/shared/domain/resource-search";
import type { StoryGraphMutation } from "@/modules/studio/domain/story-graph-editor.types";

const RECORD_PAGE_SIZE = 10;

export function useCloudWorkspaceController(
  projectId: string, tab: StudioTab,
  explorerSearch?: ResourceExplorerSearch,
  onExplorerSearchChange?: (patch: Partial<ResourceExplorerSearch>, replace?: boolean) => void,
) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const previousCloudRoute = useRef<string | null>(null);
  const { session, ready: sessionReady } = useBrowserSession(
    workspaceConnectionService.loadCloudSession,
  );
  const {
    preference: sourcePreference,
    setPreference: setSourcePreference,
  } = useWorkspaceSourcePreference(session?.userId ?? null, projectId);
  const [activeLocalWorkspace, setActiveLocalWorkspace] = useState<Awaited<ReturnType<typeof workspaceConnectionService.chooseLocalWorkspace>> | null>(null);
  const [activeLocalRegistry, setActiveLocalRegistry] = useState<SyncRegistry | null>(null);
  const [recentLocalWorkspaces, setRecentLocalWorkspaces] = useState<RecentLocalWorkspace[]>([]);
  const [localRestoreIssue, setLocalRestoreIssue] = useState<WorkspaceRestoreIssue | null>(null);
  const [restoredProjectId, setRestoredProjectId] = useState<string | null>(null);
  const [localRecords, setLocalRecords] = useState<WorkspaceSyncRecord[]>([]);
  const [localStoryGraph, setLocalStoryGraph] = useState<Awaited<ReturnType<typeof workspaceConnectionService.readLocalStoryGraph>>>(null);
  const [localContentKey, setLocalContentKey] = useState<string | null>(null);
  const [localContentLoading, setLocalContentLoading] = useState(false);
  const [localContentError, setLocalContentError] = useState("");
  const capability = cloudStudioCapability(tab);
  const localToolLinkVisible = capability.kind === "local-permission"
    || capability.kind === "cloud-graph"
    || tab === "editor"
    || tab === "aiConfig"
    || tab === "sync"
    || tab === "publishing"
    || tab === "structure"
    || tab === "settings";
  const projectListQuery = useQuery(cloudWorkspaceListQuery(session?.userId ?? null));
  const localProjectsQuery = useQuery({
    ...projectsQuery(),
    enabled: Boolean(session && localToolLinkVisible),
  });
  const listedProject = useMemo(
    () => projectListQuery.data?.find((project) => project.id === projectId || project.slug === projectId) ?? null,
    [projectId, projectListQuery.data],
  );

  const [localError, setLocalError] = useState("");
  const [selectedSyncId, setSelectedSyncId] = useState<string | null>(explorerSearch?.rsel ?? null);
  const previousExplorerSelection = useRef<{ projectId: string; tab: StudioTab; syncId?: string } | null>(null);
  const [cloudSelectedSyncId, setCloudSelectedSyncId] = useState<string | null>(null);
  const [query, setQuery] = useState(resourceExplorerEnabled ? explorerSearch?.rq ?? "" : "");
  const [debouncedQuery, setDebouncedQuery] = useState(resourceExplorerEnabled ? explorerSearch?.rq ?? "" : "");
  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 250);
    return () => window.clearTimeout(timer);
  }, [query]);
  const [resourceStatus, setResourceStatus] = useState(resourceExplorerEnabled ? explorerSearch?.rs ?? "" : "");
  const [resourceTag, setResourceTag] = useState(resourceExplorerEnabled ? explorerSearch?.rtag ?? "" : "");
  const [resourceType, setResourceType] = useState(resourceExplorerEnabled ? explorerSearch?.rt ?? "" : "");
  const [resourceCategory, setResourceCategory] = useState(resourceExplorerEnabled ? explorerSearch?.rc ?? "" : "");
  const [resourceFormat, setResourceFormat] = useState(resourceExplorerEnabled ? explorerSearch?.rf ?? "" : "");
  const [resourceScope, setResourceScope] = useState(resourceExplorerEnabled ? explorerSearch?.rscope ?? "" : "");
  const explorerTab = ["source", "style", "state", "worldHistory", "library"].includes(tab);
  useEffect(() => {
    if (!explorerSearch || !resourceExplorerEnabled) return;
    setQuery(explorerSearch.rq ?? "");
    setResourceStatus(explorerSearch.rs ?? ""); setResourceTag(explorerSearch.rtag ?? "");
    setResourceType(explorerSearch.rt ?? ""); setResourceCategory(explorerSearch.rc ?? "");
    setResourceFormat(explorerSearch.rf ?? ""); setResourceScope(explorerSearch.rscope ?? "");
  }, [projectId, tab, explorerSearch?.rq, explorerSearch?.rs, explorerSearch?.rtag,
    explorerSearch?.rt, explorerSearch?.rc, explorerSearch?.rf, explorerSearch?.rscope]);
  useEffect(() => {
    if (!resourceExplorerEnabled || !explorerSearch) return;
    if (["source", "style", "worldHistory", "library"].includes(tab)) {
      const previous = previousExplorerSelection.current;
      if (explorerSearch.rsel) setSelectedSyncId(explorerSearch.rsel);
      else if (previous?.projectId === projectId && previous.tab === tab && previous.syncId) {
        setSelectedSyncId(null);
      }
    }
    previousExplorerSelection.current = { projectId, tab, syncId: explorerSearch.rsel };
  }, [projectId, tab, explorerSearch?.rsel]);
  const updateExplorerUrl = (patch: Partial<ResourceExplorerSearch>, replace = false) => {
    if (explorerTab && resourceExplorerEnabled) onExplorerSearchChange?.(patch, replace);
  };
  const [chapterSort, setChapterSort] = useState<"chapter-asc" | "chapter-desc">("chapter-asc");
  const [pageCursorState, setPageCursorState] = useState<{
    scopeKey: string;
    cursors: (string | null)[];
  }>({ scopeKey: `${projectId}:${tab}:chapter-asc:`, cursors: [null] });
  useEffect(() => {
    setSelectedSyncId(null);
    setCloudSelectedSyncId(null);
  }, [projectId]);

  useEffect(() => {
    let active = true;
    let generation = 0;
    const refreshLocalWorkspace = () => {
      const currentGeneration = ++generation;
      setRestoredProjectId(null);
      setLocalError("");
      void workspaceConnectionService.restoreRecentLocalWorkspace(projectId)
        .then((restored) => {
          if (!active || currentGeneration !== generation) return;
          setActiveLocalWorkspace(restored.workspace);
          setActiveLocalRegistry(restored.registry);
          setRecentLocalWorkspaces(restored.recents);
          setLocalRestoreIssue(restored.issue);
          setRestoredProjectId(projectId);
        })
        .catch((cause) => {
          if (!active || currentGeneration !== generation) return;
          setLocalError(cause instanceof Error ? cause.message : "Không khôi phục được Local Workspace.");
          setRestoredProjectId(projectId);
        });
    };
    window.addEventListener(LOCAL_WORKSPACE_CHANGED_EVENT, refreshLocalWorkspace);
    refreshLocalWorkspace();
    return () => {
      active = false;
      window.removeEventListener(LOCAL_WORKSPACE_CHANGED_EVENT, refreshLocalWorkspace);
    };
  }, [projectId]);

  const localRestoreComplete = restoredProjectId === projectId;
  const localWorkspaceReady = Boolean(
    localRestoreComplete && activeLocalWorkspace && activeLocalRegistry?.remoteProjectId === projectId,
  );
  const localCandidate = localWorkspaceReady;
  const localRecordsEnabled = localCandidate && cloudTabNeedsLocalWorkspaceRecords(tab);
  const localGraphEnabled = localCandidate && (cloudStudioCapability(tab).kind === "cloud-graph" || tab === "overview");
  const cloudContentReady = shouldLoadCloudWorkspaceContent({
    preference: sourcePreference,
    localRestoreComplete,
    localWorkspaceReady,
  });
  const [graphSourceEditorOpen, setGraphSourceEditorOpen] = useState(false);
  useEffect(() => { setGraphSourceEditorOpen(false); }, [projectId, tab]);
  // Chapter editor and Ideas use metadata pagination plus exact selected record content.
  const graphTab = cloudStudioCapability(tab).kind === "cloud-graph";
  const pagedCloudTab = ["editor", "ideas", "raw", "style", "state"].includes(tab)
    || (graphTab && graphSourceEditorOpen);
  const summaryTab = tab === "statistics" || tab === "structure";
  const indexedCloudTab = ["source", "drafts", "audits", "worldHistory", "library"].includes(tab);
  const snapshotEnabled = Boolean(session) && !pagedCloudTab && !summaryTab && !indexedCloudTab
    && cloudTabNeedsWorkspaceSnapshot(tab) && cloudContentReady;
  const snapshotQuery = useQuery(
    cloudWorkspaceSnapshotQuery(session?.userId ?? null, projectId, snapshotEnabled),
  );
  // Graph screens use bounded /story-graph/page, not the full graph read.
  const graphEnabled = false;
  const graphMetaEnabled = Boolean(session) && graphTab && cloudContentReady;
  const storyGraphMetadataQuery = useQuery({
    queryKey: [...cloudWorkspaceQueryKeys.storyGraphPages(session?.userId ?? "signed-out", projectId), "metadata"],
    queryFn: () => cloudWorkspaceService.storyGraphMetadata(projectId),
    enabled: graphMetaEnabled,
    staleTime: CLOUD_SNAPSHOT_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
  const storyGraphQuery = useQuery(
    cloudWorkspaceStoryGraphQuery(session?.userId ?? null, projectId, graphEnabled),
  );
  const recordStatsEnabled = summaryTab && Boolean(session) && cloudContentReady;
  const recordStatsQuery = useQuery(cloudWorkspaceRecordStatsQuery(
    session?.userId ?? null, projectId, recordStatsEnabled,
  ));

  // TanStack Router reuses this component across SPA tab changes. Revalidate
  // project data once it is stale, while reusing fresh snapshots between tabs.
  useEffect(() => {
    const userId = session?.userId;
    if (!userId) return;
    const routeKey = `${userId}:${projectId}:${tab}`;
    const previous = previousCloudRoute.current;
    previousCloudRoute.current = routeKey;
    // Initial mount is handled by useQuery.
    if (previous === null || previous === routeKey) return;

    if (tab === "overview") {
      void queryClient.invalidateQueries({
        queryKey: workspaceSyncQueryKeys.cloudWorkspaces(userId),
        refetchType: "active",
      });
    }
    if (cloudTabNeedsWorkspaceSnapshot(tab) && !pagedCloudTab && !summaryTab && !indexedCloudTab) {
      const queryKey = cloudWorkspaceQueryKeys.snapshot(userId, projectId);
      const dataUpdatedAt = queryClient.getQueryState(queryKey)?.dataUpdatedAt ?? 0;
      if (Date.now() - dataUpdatedAt >= CLOUD_SNAPSHOT_STALE_TIME_MS) {
        void queryClient.invalidateQueries({ queryKey, refetchType: "active" });
      }
    }
    if (cloudStudioCapability(tab).kind === "cloud-graph") {
      // PERF-01R: these tabs do not consume the full Story Graph or review
      // inbox. Refresh only stale bounded pages (and their tiny metadata).
      const queryKey = cloudWorkspaceQueryKeys.storyGraphPages(userId, projectId);
      const matching = queryClient.getQueryCache().findAll({ queryKey });
      const stale = matching.some((query) =>
        Date.now() - (query.state.dataUpdatedAt || 0) >= CLOUD_SNAPSHOT_STALE_TIME_MS);
      if (stale) {
        void queryClient.invalidateQueries({ queryKey, refetchType: "active" });
      }
    }
  }, [projectId, queryClient, session?.userId, tab]);
  const view = useMemo(
    () => (snapshotQuery.data ? buildCloudWorkspaceView(snapshotQuery.data) : null),
    [snapshotQuery.data],
  );
  const [cloudDraft, setCloudDraft] = useState("");
  const [draft, setDraft] = useState("");
  const [localRequesting, setLocalRequesting] = useState(false);

  const project = view?.project ?? listedProject;
  const localProject = useMemo(
    () => project ? preferredLocalProject(project, localProjectsQuery.data ?? []) : null,
    [localProjectsQuery.data, project],
  );
  const [localDestination, localSubview] = projectDestinationForStudioTab(tab);
  const localEditHref = localProject
    ? projectDestinationHref(localProject.id, localDestination, localSubview)
    : "";
  const rememberedLocal = useMemo(
    () => rememberedWorkspaceForProject(recentLocalWorkspaces, projectId),
    [projectId, recentLocalWorkspaces],
  );
  const localAccessAction = resolveCloudLocalAccess({
    activeWorkspace: localWorkspaceReady,
    rememberedWorkspace: Boolean(rememberedLocal),
    restoreIssueCode: localRestoreIssue?.code ?? null,
  });
  const localContentRequestKey = localCandidate && activeLocalWorkspace
    ? `${projectId}:${activeLocalWorkspace.manifest.workspaceId}:${localRecordsEnabled ? "records" : localGraphEnabled ? "graph" : "none"}`
    : null;

  useEffect(() => {
    if (!localRecordsEnabled && !localGraphEnabled) {
      setLocalRecords([]);
      setLocalStoryGraph(null);
      setLocalContentKey(null);
      setLocalContentError("");
      setLocalContentLoading(false);
      return;
    }
    if (!activeLocalWorkspace) return;
    let active = true;
    setLocalContentLoading(true);
    setLocalContentError("");
    void Promise.all([
      localRecordsEnabled
        ? workspaceConnectionService
            .scanLocalWorkspace(activeLocalWorkspace)
            .then((records) => workspaceConnectionService.ensureLocalSyncIds(activeLocalWorkspace, records))
        : Promise.resolve([] as WorkspaceSyncRecord[]),
      localGraphEnabled
        ? workspaceConnectionService.readLocalStoryGraph(activeLocalWorkspace)
        : Promise.resolve(null),
    ])
      .then(([records, graph]) => {
        if (!active) return;
        setLocalRecords(records);
        setLocalStoryGraph(graph);
        setLocalContentKey(localContentRequestKey);
      })
      .catch((cause) => {
        if (!active) return;
        setLocalContentError(cause instanceof Error ? cause.message : "Không đọc được dữ liệu Local.");
        setLocalRecords([]);
        setLocalStoryGraph(null);
        setLocalContentKey(localContentRequestKey);
      })
      .finally(() => {
        if (active) setLocalContentLoading(false);
      });
    return () => { active = false; };
  }, [activeLocalWorkspace, localContentRequestKey, localGraphEnabled, localRecordsEnabled]);

  const localView = useMemo(() => {
    if (!localCandidate || !localRecordsEnabled || localContentKey !== localContentRequestKey || !project) return null;
    return buildCloudWorkspaceView({ project, records: localRecords });
  }, [localCandidate, localContentKey, localContentRequestKey, localRecords, localRecordsEnabled, project]);
  const localTabRecords = useMemo(
    () => recordsForCloudStudioTab(tab, localView?.records ?? []),
    [localView, tab],
  );
  const cloudSourceAvailable = Boolean(listedProject ?? view?.project);
  const dataSource = resolveWorkspaceDataSource({
    preference: sourcePreference,
    localWorkspaceReady,
    cloudContentAvailable: cloudSourceAvailable,
  });
  useEffect(() => {
    if (explorerSearch && resourceExplorerEnabled) return;
    setResourceStatus(""); setResourceTag(""); setResourceType("");
    setResourceCategory(""); setResourceFormat(""); setResourceScope("");
  }, [projectId, tab, dataSource, Boolean(explorerSearch)]);
  const localPrimary = dataSource === "local" && localCandidate;
  const activeView = localPrimary && localRecordsEnabled ? localView : view;

  const resourcePageEnabled = resourceExplorerEnabled
    && ["source", "style", "worldHistory", "library"].includes(tab)
    && !localPrimary && Boolean(session) && cloudContentReady;
  const recordPagingEnabled = pagedCloudTab && !resourcePageEnabled
    && !localPrimary && Boolean(session) && cloudContentReady;
  const resourcePageWaitingForQuery = resourcePageEnabled
    && (query.trim() !== debouncedQuery.trim()
      || (explorerSearch?.rq ?? "").trim() !== debouncedQuery.trim());
  const recordIndexEnabled = (["drafts", "audits"].includes(tab)
    || (!resourceExplorerEnabled && ["source", "worldHistory", "library"].includes(tab)))
    && !localPrimary && Boolean(session) && cloudContentReady;
  const recordIndexQuery = useQuery(cloudWorkspaceRecordIndexQuery(
    session?.userId ?? null, projectId, recordIndexEnabled,
  ));
  const requestedResourcePage = Number(explorerSearch?.rp);
  const resourcePage = Number.isSafeInteger(requestedResourcePage)
    && requestedResourcePage > 0 && requestedResourcePage <= 100_000 ? requestedResourcePage : 1;
  const resourceGroup = explorerSearch?.rg === "type" || explorerSearch?.rg === "category"
    || explorerSearch?.rg === "status" ? explorerSearch.rg : "none";
  const resourceSort = explorerSearch?.rsort === "default" || explorerSearch?.rsort === "title-asc"
    || explorerSearch?.rsort === "title-desc" ? explorerSearch.rsort : "updated-desc";
  const resourceExplorerQuery = useQuery(cloudWorkspaceResourceExplorerPageQuery(
    session?.userId ?? null, projectId, {
      view: tab === "style" || tab === "worldHistory" || tab === "library" ? tab : "source",
      page: resourcePage,
      pageSize: 20,
      q: debouncedQuery.trim() || undefined,
      recordType: isBrowseRecordType(resourceType) ? resourceType : undefined,
      category: resourceCategory || undefined,
      status: resourceStatus || undefined,
      tag: resourceTag || undefined,
      format: resourceFormat || undefined,
      scope: isResourceScope(resourceScope) ? resourceScope : undefined,
      group: resourceGroup,
      sort: resourceSort,
      selectedSyncId: !explorerSearch?.rp ? explorerSearch?.rsel : undefined,
    }, resourcePageEnabled,
  ));
  useEffect(() => {
    if (!resourcePageEnabled || resourcePageWaitingForQuery || resourceExplorerQuery.isPlaceholderData
      || explorerSearch?.rp || !explorerSearch?.rsel) return;
    const selectedPage = resourceExplorerQuery.data?.selectedPage;
    if (selectedPage && selectedPage > 1) {
      updateExplorerUrl({ rp: String(selectedPage) }, true);
    } else if (selectedPage === null && resourceExplorerQuery.isSuccess) {
      updateExplorerUrl({ rsel: undefined }, true);
    }
  }, [resourcePageEnabled, resourcePageWaitingForQuery, explorerSearch?.rp, explorerSearch?.rsel,
    resourceExplorerQuery.data?.selectedPage, resourceExplorerQuery.isSuccess,
    resourceExplorerQuery.isPlaceholderData]);
  useEffect(() => {
    if (!resourcePageEnabled || resourcePageWaitingForQuery || resourceExplorerQuery.isPlaceholderData
      || !resourceExplorerQuery.data?.totalCount) return;
    const lastPage = Math.max(1, Math.ceil(resourceExplorerQuery.data.totalCount / 20));
    if (resourcePage > lastPage) updateExplorerUrl({ rp: lastPage > 1 ? String(lastPage) : undefined }, true);
  }, [resourcePageEnabled, resourcePageWaitingForQuery, resourcePage,
    resourceExplorerQuery.data?.totalCount, resourceExplorerQuery.isPlaceholderData]);
  const pageScopeKey = `${projectId}:${tab}:${chapterSort}:${debouncedQuery}:${resourceStatus}:${resourceTag}:${resourceCategory}`;
  const currentPageCursors = pageCursorsForScope(pageCursorState, pageScopeKey);
  const recordCursor = currentPageCursors[currentPageCursors.length - 1] ?? null;
  const browseType = tab === "ideas" ? "IDEA" as const : "DOCUMENT" as const;
  const browseSubtype = tab === "ideas" ? "" : tab === "style" ? "STYLE_GUIDE"
    : tab === "state" ? "CANON" : tab === "outline" ? "ARC_OUTLINE"
    : tab === "plans" ? "CHAPTER_OUTLINE" : tab === "foreshadowing" ? "THREAD" : "CHAPTER";
  const browseBranch = tab === "raw" ? "RAW" as const : undefined;
  const recordPageQuery = useQuery(cloudWorkspaceRecordPageQuery(
    session?.userId ?? null, projectId, browseType, browseSubtype, debouncedQuery.trim(),
    recordCursor, ["editor", "raw"].includes(tab) ? chapterSort : undefined,
    RECORD_PAGE_SIZE, recordPagingEnabled, browseBranch, resourceStatus || undefined, resourceTag || undefined,
    tab === "style" ? resourceCategory || undefined : undefined,
  ));
  const recordMetadata = useMemo<WorkspaceSyncRecord[]>(
    () => (recordPageQuery.data?.items ?? []).map((record) => ({
      ...record,
      contentMd: "",
      contentJson: null,
      contentHash: "",
      versionId: record.versionId ?? undefined,
      versionKind: record.versionKind ?? undefined,
      versionNumber: record.versionNumber ?? undefined,
      chapterNumber: record.chapterNumber ?? undefined,
    })),
    [recordPageQuery.data],
  );
  const indexMetadata = useMemo<WorkspaceSyncRecord[]>(
    () => (recordIndexQuery.data?.items ?? []).map((record) => ({
      ...record,
      contentMd: "",
      contentJson: null,
      contentHash: "",
      versionId: record.versionId ?? undefined,
      versionKind: record.versionKind ?? undefined,
      versionNumber: record.versionNumber ?? undefined,
      chapterNumber: record.chapterNumber ?? undefined,
    })),
    [recordIndexQuery.data],
  );
  const resourcePageMetadata = useMemo<WorkspaceSyncRecord[]>(
    () => (resourceExplorerQuery.data?.items ?? []).map((record) => ({
      ...record,
      contentMd: "",
      contentJson: null,
      contentHash: "",
      versionId: record.versionId ?? undefined,
      versionKind: record.versionKind ?? undefined,
      versionNumber: record.versionNumber ?? undefined,
      chapterNumber: record.chapterNumber ?? undefined,
    })),
    [resourceExplorerQuery.data],
  );
  const visibleResourcePageRecords = useMemo(
    () => resourcePageWaitingForQuery || resourceExplorerQuery.isPlaceholderData ? []
      : recordsForCloudStudioTab(tab, resourcePageMetadata),
    [resourcePageMetadata, tab, resourcePageWaitingForQuery,
      resourceExplorerQuery.isPlaceholderData],
  );
  const indexedTabRecords = useMemo(
    () => recordsForCloudStudioTab(tab, indexMetadata),
    [indexMetadata, tab],
  );
  const visibleIndexedTabRecords = useMemo(() => {
    return indexedTabRecords.filter((record) =>
      resourceSearchMatches(query, record.title, record.sourceRef, record.subtype,
        record.summary, record.tags?.join(" "), record.syncId, record.cloudId)
      && (!resourceStatus || record.status === resourceStatus)
      && (!resourceTag || record.tags?.includes(resourceTag))
      && (!resourceType || record.recordType === resourceType)
      && (!resourceCategory || (resourceCategory === "__unclassified__" ? !record.subtype : record.subtype === resourceCategory))
      && (!resourceFormat || resourceSourceFormat(record.sourceRef) === resourceFormat)
      && (!resourceScope || record.scope === resourceScope));
  }, [indexedTabRecords, query, resourceStatus, resourceTag, resourceType, resourceCategory, resourceFormat, resourceScope]);
  // The old snapshot path used this same README/document guard. Apply it to
  // new paged results too, not only to full snapshots and local workspaces.
  const visiblePageRecords = useMemo(
    () => recordsForCloudStudioTab(tab, recordMetadata),
    [recordMetadata, tab],
  );
  const currentMetadata = resourcePageEnabled ? visibleResourcePageRecords
    : recordIndexEnabled ? visibleIndexedTabRecords : visiblePageRecords;
  const searching = Boolean(query.trim() || debouncedQuery.trim());
  const selectedMetadata = currentMetadata.find((record) => record.syncId === selectedSyncId)
    ?? (resourcePageEnabled && explorerSearch?.rsel
      ? currentMetadata.find((record) => record.syncId === explorerSearch.rsel) : null)
    // While searching, never fall back to the first match: that silently
    // opened another chapter (and reloaded the editor) mid-typing.
    ?? (searching ? null : currentMetadata[0] ?? null);
  const recordActiveSyncId = recordPagingEnabled || recordIndexEnabled || resourcePageEnabled
    ? selectedMetadata?.syncId ?? (searching ? selectedSyncId : null) : null;
  const exactRecordType = recordIndexEnabled || resourcePageEnabled
    ? selectedMetadata?.recordType ?? browseType : browseType;
  const recordDetailQuery = useQuery(cloudWorkspaceRecordDetailQuery(
    session?.userId ?? null, projectId, exactRecordType, recordActiveSyncId,
    browseBranch ?? "CURRENT", recordPagingEnabled || recordIndexEnabled || resourcePageEnabled,
  ));
  const tabRecords = useMemo(
    () => resourcePageEnabled ? visibleResourcePageRecords
      : recordIndexEnabled ? visibleIndexedTabRecords : recordPagingEnabled ? visiblePageRecords
      : recordsForCloudStudioTab(tab, activeView?.records ?? [], activeView?.chapterRawRecords ?? [], activeView?.chapterApprovedRecords ?? []),
    [resourcePageEnabled, visibleResourcePageRecords, recordIndexEnabled, visibleIndexedTabRecords,
      recordPagingEnabled, visiblePageRecords, activeView, tab],
  );
  const cloudTabRecords = useMemo(
    () => resourcePageEnabled ? visibleResourcePageRecords
      : recordIndexEnabled ? indexedTabRecords : recordPagingEnabled ? visiblePageRecords
      : recordsForCloudStudioTab(tab, view?.records ?? [], view?.chapterRawRecords ?? [], view?.chapterApprovedRecords ?? []),
    [resourcePageEnabled, visibleResourcePageRecords, recordIndexEnabled, indexedTabRecords,
      recordPagingEnabled, visiblePageRecords, view, tab],
  );

  useEffect(() => {
    if ((recordIndexEnabled && recordIndexQuery.isPending)
      || (recordPagingEnabled && recordPageQuery.isPending)
      || (resourcePageEnabled && (resourceExplorerQuery.isPending
        || resourcePageWaitingForQuery))) return;
    if (resourcePageEnabled && !explorerSearch?.rp && explorerSearch?.rsel
      && (resourceExplorerQuery.data?.selectedPage ?? 1) > 1) return;
    // Searching filters the list only; the open record changes only when
    // the author clicks a result. Without this, typing a chapter search
    // auto-opened the first match and cut the typed text.
    if (query.trim() || debouncedQuery.trim()) return;
    if (!tabRecords.length) {
      setSelectedSyncId(null);
      return;
    }
    if (!tabRecords.some((record) => record.syncId === selectedSyncId)) {
      const linked = resourcePageEnabled && explorerSearch?.rsel
        ? tabRecords.find((record) => record.syncId === explorerSearch.rsel) : null;
      setSelectedSyncId(linked?.syncId ?? tabRecords[0]?.syncId ?? null);
    }
  }, [selectedSyncId, tabRecords, recordIndexEnabled, recordIndexQuery.isPending,
    recordPagingEnabled, recordPageQuery.isPending, resourcePageEnabled,
    resourceExplorerQuery.isPending, resourceExplorerQuery.data?.selectedPage,
    resourcePageWaitingForQuery, explorerSearch?.rp, explorerSearch?.rsel, query, debouncedQuery]);

  useEffect(() => {
    if (query.trim() || debouncedQuery.trim()) return;
    if (!cloudTabRecords.length) {
      setCloudSelectedSyncId(null);
      return;
    }
    if (!cloudTabRecords.some((record) => record.syncId === cloudSelectedSyncId)) {
      setCloudSelectedSyncId(cloudTabRecords[0]?.syncId ?? null);
    }
  }, [cloudSelectedSyncId, cloudTabRecords, query, debouncedQuery]);

  const records = useMemo(() => {
    if (recordPagingEnabled || resourcePageEnabled) return tabRecords;
    return tabRecords.filter((record) =>
      resourceSearchMatches(query, record.title, record.sourceRef, record.subtype,
        record.summary, record.tags?.join(" "), record.syncId, record.cloudId)
      && (!resourceStatus || record.status === resourceStatus)
      && (!resourceTag || record.tags?.includes(resourceTag))
      && (!resourceType || record.recordType === resourceType)
      && (!resourceCategory || (resourceCategory === "__unclassified__" ? !record.subtype : record.subtype === resourceCategory))
      && (!resourceFormat || resourceSourceFormat(record.sourceRef) === resourceFormat)
      && (!resourceScope || record.scope === resourceScope),
    );
  }, [query, tabRecords, recordPagingEnabled, resourcePageEnabled, resourceStatus, resourceTag,
    resourceType, resourceCategory, resourceFormat, resourceScope]);
  useEffect(() => {
    if (recordPagingEnabled || recordIndexEnabled || resourcePageEnabled
      || !["source", "style", "state", "worldHistory", "library"].includes(tab)) return;
    if (query.trim() || debouncedQuery.trim()) return;
    if (!records.some((record) => record.syncId === selectedSyncId)) {
      setSelectedSyncId(records[0]?.syncId ?? null);
    }
  }, [recordPagingEnabled, recordIndexEnabled, resourcePageEnabled, records, selectedSyncId, tab, query, debouncedQuery]);
  const selected = recordPagingEnabled || recordIndexEnabled || resourcePageEnabled
    ? (recordDetailQuery.data?.syncId === recordActiveSyncId ? recordDetailQuery.data : null)
    : selectCloudWorkspaceRecord(["source", "style", "state", "worldHistory", "library"].includes(tab)
      ? records : tabRecords, selectedSyncId);
  const cloudSelected = recordPagingEnabled || recordIndexEnabled || resourcePageEnabled
    ? selected
    : selectCloudWorkspaceRecord(cloudTabRecords, cloudSelectedSyncId);
  const refreshPagedEditor = async (
    record: WorkspaceSyncRecord,
    action: "save" | "create" | "delete",
  ) => {
    const userId = session?.userId ?? "signed-out";
    const scope = cloudMutationCacheScope(record, action);
    const work: Array<Promise<unknown>> = [
      // Query key includes the family: do not refresh unrelated tab pages.
      queryClient.invalidateQueries({
        queryKey: [...cloudWorkspaceQueryKeys.recordPages(userId, projectId), scope.family],
        refetchType: "active",
      }),
      queryClient.invalidateQueries({
        queryKey: cloudWorkspaceQueryKeys.recordIndex(userId, projectId),
        refetchType: "active",
      }),
      queryClient.invalidateQueries({
        queryKey: cloudWorkspaceQueryKeys.resourceExplorerPages(userId, projectId),
        refetchType: "active",
      }),
      queryClient.invalidateQueries({
        queryKey: [...cloudWorkspaceQueryKeys.all, "record-detail", userId, projectId,
          scope.family, scope.syncId],
        refetchType: action === "delete" ? "none" : "active",
      }),
      // The full snapshot is a deliberate sync/graph read. Make stale but
      // never trigger its download just because a single owner changed.
      queryClient.invalidateQueries({
        queryKey: cloudWorkspaceQueryKeys.snapshot(userId, projectId),
        refetchType: "none",
      }),
      queryClient.invalidateQueries({
        queryKey: workspaceSyncQueryKeys.cloudWorkspaces(userId),
        refetchType: "none",
      }),
    ];
    if (scope.invalidateCounts) {
      work.push(queryClient.invalidateQueries({
        queryKey: cloudWorkspaceQueryKeys.recordStats(userId, projectId),
        refetchType: "active",
      }));
    }
    if (scope.invalidateTimeline) {
      work.push(queryClient.invalidateQueries({
        queryKey: ["cloud-workspace", "chapter-timeline", userId, projectId],
        refetchType: "active",
      }));
    }
    if (scope.invalidateGraph) {
      work.push(queryClient.invalidateQueries({
        queryKey: cloudWorkspaceQueryKeys.storyGraph(userId, projectId),
        refetchType: "active",
      }));
      work.push(queryClient.invalidateQueries({
        queryKey: cloudWorkspaceQueryKeys.storyGraphPages(userId, projectId),
        refetchType: "active",
      }));
    }
    await Promise.all(work);
  };
  const readLatestPagedRecord = async (record: WorkspaceSyncRecord) => {
    try {
      return await cloudWorkspaceService.recordDetail(
        projectId, record.recordType, record.syncId,
        record.versionKind === "RAW" ? "RAW" : "CURRENT",
      );
    } catch (cause) {
      if (cause instanceof CloudApiError && cause.status === 404) return null;
      throw cause;
    }
  };
  const recordSave = useCloudWorkspaceRecordSave({
    projectId,
    tab,
    userId: session?.userId ?? null,
    dataSource,
    selected,
    draft,
    setDraft,
    activeLocalWorkspace,
    setLocalRecords,
    refreshSnapshot: () => snapshotQuery.refetch(),
    refreshAfterMutation: recordPagingEnabled || recordIndexEnabled ? refreshPagedEditor : undefined,
    readLatestRecord: recordPagingEnabled || recordIndexEnabled ? readLatestPagedRecord : undefined,
  });
  const cloudRecordSave = useCloudWorkspaceRecordSave({
    projectId,
    tab,
    userId: session?.userId ?? null,
    dataSource: "cloud",
    selected: cloudSelected,
    draft: cloudDraft,
    setDraft: setCloudDraft,
    activeLocalWorkspace: null,
    setLocalRecords: () => {},
    refreshSnapshot: () => snapshotQuery.refetch(),
    refreshAfterMutation: recordPagingEnabled || recordIndexEnabled ? refreshPagedEditor : undefined,
    readLatestRecord: recordPagingEnabled || recordIndexEnabled ? readLatestPagedRecord : undefined,
  });

  const loadedDraftBase = useRef<{ key: string; body: string } | null>(null);
  const loadedCloudDraftBase = useRef<{ key: string; body: string } | null>(null);
  useEffect(() => {
    if (!selected) return;
    const key = `${selected.recordType}:${selected.syncId}`;
    const body = editableCloudRecordContent(selected);
    const base = loadedDraftBase.current;
    // A background detail refetch must never overwrite unsubmitted edits.
    if (shouldRefreshCloudDraft(base, key, draft)) setDraft(body);
    loadedDraftBase.current = { key, body };
  }, [selected?.contentMd, selected?.syncId, selected?.versionId]);

  useEffect(() => {
    if (!cloudSelected) return;
    const key = `${cloudSelected.recordType}:${cloudSelected.syncId}`;
    const body = editableCloudRecordContent(cloudSelected);
    const base = loadedCloudDraftBase.current;
    if (shouldRefreshCloudDraft(base, key, cloudDraft)) setCloudDraft(body);
    loadedCloudDraftBase.current = { key, body };
  }, [cloudSelected?.contentMd, cloudSelected?.syncId, cloudSelected?.versionId]);

  useEffect(() => {
    recordSave.setSaveError("");
    recordSave.setNotice("");
  }, [selected?.syncId]);

  useEffect(() => {
    cloudRecordSave.setSaveError("");
    cloudRecordSave.setNotice("");
  }, [cloudSelected?.syncId]);

  async function requestLocalAccess() {
    if (!project) return;
    setLocalRequesting(true);
    setLocalError("");
    try {
      if (localAccessAction === "OPEN_SYNC") {
        await navigate({ to: cloudProjectSyncHref(project.id) as "/" });
        return;
      }
      const workspace = localAccessAction === "RESTORE_SAVED" && rememberedLocal
        ? await workspaceConnectionService.openRecentLocalWorkspace(rememberedLocal.workspaceId)
        : await workspaceConnectionService.chooseLocalWorkspace(project.name);
      const registry = await workspaceConnectionService.readRegistry(workspace);
      const nextRegistry = registry.remoteProjectId === project.id
        ? registry
        : await workspaceConnectionService.bindCloudProject(workspace, project);
      setActiveLocalWorkspace(workspace);
      setActiveLocalRegistry(nextRegistry);
      setRestoredProjectId(projectId);
      setLocalRestoreIssue(null);
      await navigate({ to: cloudProjectSyncHref(project.id) as "/" });
    } catch (cause) {
      setLocalError(
        cause instanceof Error ? cause.message : "Không cấp được quyền Local Workspace.",
      );
    } finally {
      setLocalRequesting(false);
    }
  }

  async function mutateCloudStoryGraph(mutation: StoryGraphMutation) {
    if (dataSource !== "cloud") throw new Error("CLOUD_GRAPH_EDITOR_REQUIRES_CLOUD_SOURCE");
    const result = await cloudWorkspaceService.mutateStoryGraph(
      projectId, storyGraphMetadataQuery.data?.snapshotId ?? null, mutation);
    // A mutation uploads a new snapshot. Invalidate every bounded Graph page,
    // so the next read cannot silently show the previous generation.
    await queryClient.invalidateQueries({
      queryKey: cloudWorkspaceQueryKeys.storyGraphPages(session?.userId ?? "signed-out", projectId),
      refetchType: "active",
    });
    return result;
  }

  async function reloadCloudStoryGraph() {
    await queryClient.invalidateQueries({
      queryKey: cloudWorkspaceQueryKeys.storyGraphPages(session?.userId ?? "signed-out", projectId),
      refetchType: "active",
    });
  }

  async function createCloudRecord(title: string, body: string, kind?: LibraryRecordKind) {
    const record = await cloudRecordSave.createCloudRecord(title, body,
      view?.records ?? (resourcePageEnabled ? resourcePageMetadata
        : recordIndexEnabled ? indexMetadata : recordMetadata), kind);
    if (record) {
      setCloudSelectedSyncId(record.syncId);
      setSelectedSyncId(record.syncId);
      if (recordPagingEnabled) {
        setPageCursorState({ scopeKey: pageScopeKey, cursors: [null] });
        void queryClient.invalidateQueries({
          queryKey: cloudWorkspaceQueryKeys.recordPages(session?.userId ?? "signed-out", projectId),
        });
      }
      if (resourcePageEnabled) {
        updateExplorerUrl({ rp: undefined, rsel: record.syncId });
        void queryClient.invalidateQueries({
          queryKey: cloudWorkspaceQueryKeys.resourceExplorerPages(session?.userId ?? "signed-out", projectId),
        });
      }
    }
    return record;
  }

  return {
    session,
    sessionReady,
    project,
    view: activeView,
    recordStats: recordStatsEnabled ? recordStatsQuery.data ?? null : null,
    setGraphSourceEditorOpen,
    storyGraph: localPrimary
      ? localContentKey === localContentRequestKey ? localStoryGraph?.graph ?? null : null
      : storyGraphQuery.data ?? null,
    dataSource,
    sourcePreference,
    setSourcePreference,
    sourceAvailability: {
      local: localWorkspaceReady,
      cloud: cloudSourceAvailable,
    },
    records,
    tabRecords,
    serverPager: resourcePageEnabled ? {
      page: resourcePage,
      pageCount: resourcePageWaitingForQuery || resourceExplorerQuery.data?.totalCount === undefined
        ? null : Math.max(1, Math.ceil(resourceExplorerQuery.data.totalCount / 20)),
      totalCount: resourcePageWaitingForQuery ? null : resourceExplorerQuery.data?.totalCount ?? null,
      loading: resourcePageWaitingForQuery || resourceExplorerQuery.isFetching
        || resourceExplorerQuery.isPlaceholderData,
      sortDirection: "asc" as const,
      toggleSort: () => {},
      hasPrevious: !resourcePageWaitingForQuery && !resourceExplorerQuery.isFetching && resourcePage > 1,
      hasNext: !resourcePageWaitingForQuery && !resourceExplorerQuery.isFetching
        && resourcePage * 20 < (resourceExplorerQuery.data?.totalCount ?? 0),
      next: () => {
        if (resourcePageWaitingForQuery || resourceExplorerQuery.isFetching) return;
        setSelectedSyncId(null);
        updateExplorerUrl({ rp: String(resourcePage + 1), rsel: undefined });
      },
      previous: () => {
        if (resourcePageWaitingForQuery || resourceExplorerQuery.isFetching) return;
        setSelectedSyncId(null);
        updateExplorerUrl({ rp: resourcePage > 2 ? String(resourcePage - 1) : undefined,
          rsel: undefined });
      },
    } : recordPagingEnabled ? {
      page: currentPageCursors.length,
      pageCount: recordPageQuery.data?.totalCount === undefined
        ? null : Math.max(1, Math.ceil(recordPageQuery.data.totalCount / RECORD_PAGE_SIZE)),
      totalCount: recordPageQuery.data?.totalCount ?? null,
      loading: recordPageQuery.isFetching,
      sortDirection: chapterSort === "chapter-asc" ? "asc" as const : "desc" as const,
      toggleSort: () => {
        setChapterSort((value) => value === "chapter-asc" ? "chapter-desc" : "chapter-asc");
        setSelectedSyncId(null);
        setCloudSelectedSyncId(null);
      },
      hasPrevious: !recordPageQuery.isFetching && currentPageCursors.length > 1,
      hasNext: !recordPageQuery.isFetching && Boolean(recordPageQuery.data?.nextCursor),
      next: () => {
        if (recordPageQuery.isFetching) return;
        const cursor = recordPageQuery.data?.nextCursor;
        if (!cursor) return;
        setSelectedSyncId(null);
        setCloudSelectedSyncId(null);
        setPageCursorState({ scopeKey: pageScopeKey, cursors: [...currentPageCursors, cursor] });
      },
      previous: () => {
        if (recordPageQuery.isFetching) return;
        setSelectedSyncId(null);
        setCloudSelectedSyncId(null);
        setPageCursorState({
          scopeKey: pageScopeKey,
          cursors: currentPageCursors.length > 1 ? currentPageCursors.slice(0, -1) : [null],
        });
      },
    } : undefined,
    selected,
    authorWorkingExists: hasAuthorChapterWorking(view?.records ?? [], selected?.syncId),
    localProject: localWorkspaceReady && activeLocalWorkspace
      ? {
          workspaceId: activeLocalWorkspace.manifest.workspaceId,
          projectId: localProject?.id ?? activeLocalWorkspace.handle.name,
        }
      : null,
    localEditHref,
    activeLocalWorkspace: localWorkspaceReady ? activeLocalWorkspace : null,
    activeLocalRegistry: localWorkspaceReady ? activeLocalRegistry : null,
    rememberedLocal,
    localRestoreIssue: localRestoreComplete ? localRestoreIssue : null,
    localAccessAction,
    selectedSyncId,
    query,
    explorerSearch: resourceExplorerEnabled ? explorerSearch : undefined,
    updateExplorerUrl,
    submitQuery: (value?: string) => setDebouncedQuery(value ?? query),
    // Full chapter search (Enter in the chapter rail): filter the list on
    // the server WITHOUT clearing the open chapter. The generic setQuery
    // below nulls the selection, which unmounted the editor and looked
    // like a full-screen reload; here the editor stays mounted and only
    // the rail shows its local loading state.
    submitChapterSearch: (value: string) => {
      setQuery(value);
      setDebouncedQuery(value);
    },
    resourceFacets: recordIndexEnabled ? indexedTabRecords : tabRecords,
    resourceFacetCounts: resourcePageEnabled ? resourceExplorerQuery.data?.facetCounts : undefined,
    resourceStatus,
    setResourceStatus: (next: string) => { setResourceStatus(next); setSelectedSyncId(null); updateExplorerUrl({ rs: next || undefined, rp: undefined, rsel: undefined }); },
    resourceTag,
    setResourceTag: (next: string) => { setResourceTag(next); setSelectedSyncId(null); updateExplorerUrl({ rtag: next || undefined, rp: undefined, rsel: undefined }); },
    resourceType,
    setResourceType: (next: string) => { setResourceType(next); setSelectedSyncId(null); updateExplorerUrl({ rt: next || undefined, rp: undefined, rsel: undefined }); },
    resourceCategory,
    setResourceCategory: (next: string) => { setResourceCategory(next); setSelectedSyncId(null); updateExplorerUrl({ rc: next || undefined, rp: undefined, rsel: undefined }); },
    resourceFormat,
    setResourceFormat: (next: string) => { setResourceFormat(next); setSelectedSyncId(null); updateExplorerUrl({ rf: next || undefined, rp: undefined, rsel: undefined }); },
    resourceScope,
    setResourceScope: (next: string) => { setResourceScope(next); setSelectedSyncId(null); updateExplorerUrl({ rscope: next || undefined, rp: undefined, rsel: undefined }); },
    clearResourceFilters: () => {
      setResourceStatus(""); setResourceTag(""); setResourceType("");
      setResourceCategory(""); setResourceFormat(""); setResourceScope("");
      setSelectedSyncId(null);
      updateExplorerUrl({ rs: undefined, rtag: undefined, rt: undefined,
        rc: undefined, rf: undefined, rscope: undefined, rp: undefined, rsel: undefined });
    },
    draft,
    dirty: isCloudRecordEditDirty(selected, draft)
      || isCloudRecordEditDirty(cloudSelected, cloudDraft),
    saving: recordSave.saving || cloudRecordSave.saving,
    localRequesting,
    localError,
    saveError: recordSave.saveError,
    commitWarning: recordSave.commitWarning,
    notice: recordSave.notice,
    conflict: recordSave.conflict,
    saveAgainstLatest: recordSave.saveAgainstLatest,
    loadLatestConflict: recordSave.loadLatestConflict,
    projectLoading: projectListQuery.isPending && Boolean(session),
    contentLoading: localPrimary && (localRecordsEnabled || localGraphEnabled)
      ? localContentLoading || localContentKey !== localContentRequestKey
      : (snapshotEnabled && snapshotQuery.isPending) || (graphEnabled && storyGraphQuery.isPending)
        // A search/page refetch must not blank the whole screen while a
        // record is open: the editor stays mounted, the rail loads locally.
        || (recordPagingEnabled && !graphTab && recordPageQuery.isPending
          && !selectedSyncId && !recordPageQuery.data)
        || (recordStatsEnabled && recordStatsQuery.isPending)
        || (recordIndexEnabled && recordIndexQuery.isPending)
        || (resourcePageEnabled && (resourceExplorerQuery.isPending || resourcePageWaitingForQuery)),
    recordDetailLoading: (recordPagingEnabled || recordIndexEnabled || resourcePageEnabled)
      && Boolean(recordActiveSyncId && recordDetailQuery.isPending),
    recordDetailError: (recordPagingEnabled || recordIndexEnabled || resourcePageEnabled)
      && !selected && recordDetailQuery.error instanceof Error ? recordDetailQuery.error.message : "",
    retryRecordDetail: () => recordDetailQuery.refetch(),
    error: projectListQuery.error instanceof Error
      ? projectListQuery.error.message
      : localContentError && localPrimary
      ? localContentError
      : recordPagingEnabled && recordPageQuery.error instanceof Error
      ? recordPageQuery.error.message
      : recordStatsEnabled && recordStatsQuery.error instanceof Error
      ? recordStatsQuery.error.message
      : recordIndexEnabled && recordIndexQuery.error instanceof Error
      ? recordIndexQuery.error.message
      : resourcePageEnabled && resourceExplorerQuery.error instanceof Error
      ? resourceExplorerQuery.error.message
      : snapshotEnabled && snapshotQuery.error instanceof Error && !localPrimary
      ? snapshotQuery.error.message
      : storyGraphQuery.error instanceof Error && !localPrimary
        ? storyGraphQuery.error.message
        : "",
    setQuery: (next: string) => {
      setQuery(next);
      setSelectedSyncId(null);
      setCloudSelectedSyncId(null);
      updateExplorerUrl({ rq: next || undefined, rp: undefined, rsel: undefined }, true);
    },
    setDraft,
    select: (syncId: string | null, replace = false) => {
      setSelectedSyncId(syncId);
      if (recordIndexEnabled || resourcePageEnabled) {
        updateExplorerUrl({ rsel: syncId ?? undefined }, replace);
      }
    },
    save: recordSave.save,
    deleteRecord: recordSave.deleteRecord,
    upgradeVersion: (options: { contentJsonOverride?: Record<string, unknown> } = {}) =>
      recordSave.save({ upgradeVersion: true, contentJsonOverride: options.contentJsonOverride }),
    createCloudRecord,
    cloudEditor: {
      serverPager: recordPagingEnabled ? {
        page: currentPageCursors.length,
        pageCount: recordPageQuery.data?.totalCount === undefined
          ? null : Math.max(1, Math.ceil(recordPageQuery.data.totalCount / RECORD_PAGE_SIZE)),
        totalCount: recordPageQuery.data?.totalCount ?? null,
        loading: recordPageQuery.isFetching,
        sortDirection: "asc" as const,
        toggleSort: () => {},
        hasPrevious: currentPageCursors.length > 1,
        hasNext: Boolean(recordPageQuery.data?.nextCursor),
        next: () => {
          const cursor = recordPageQuery.data?.nextCursor;
          if (!cursor || recordPageQuery.isFetching) return;
          setPageCursorState({ scopeKey: pageScopeKey, cursors: [...currentPageCursors, cursor] });
          setSelectedSyncId(null);
          setCloudSelectedSyncId(null);
        },
        previous: () => {
          if (currentPageCursors.length < 2 || recordPageQuery.isFetching) return;
          setPageCursorState({ scopeKey: pageScopeKey, cursors: currentPageCursors.slice(0, -1) });
          setSelectedSyncId(null);
          setCloudSelectedSyncId(null);
        },
      } : undefined,
      recordDetailLoading: recordPagingEnabled && Boolean(recordActiveSyncId && recordDetailQuery.isPending),
      recordDetailError: recordPagingEnabled && recordDetailQuery.error instanceof Error ? recordDetailQuery.error.message : "",
      retryRecordDetail: () => recordDetailQuery.refetch(),
      project,
      dataSource: "cloud" as const,
      records: cloudTabRecords.filter((record) => {
        if (recordPagingEnabled || resourcePageEnabled) return true;
        return resourceSearchMatches(query, record.title, record.sourceRef, record.subtype,
          record.summary, record.tags?.join(" "), record.syncId, record.cloudId);
      }),
      tabRecords: cloudTabRecords,
      selected: cloudSelected,
      authorWorkingExists: hasAuthorChapterWorking(view?.records ?? [], cloudSelected?.syncId),
      selectedSyncId: cloudSelectedSyncId,
      query,
      draft: cloudDraft,
      dirty: isCloudRecordEditDirty(cloudSelected, cloudDraft),
      saving: cloudRecordSave.saving,
      saveError: cloudRecordSave.saveError,
      commitWarning: cloudRecordSave.commitWarning,
      notice: cloudRecordSave.notice,
      conflict: cloudRecordSave.conflict,
      saveAgainstLatest: cloudRecordSave.saveAgainstLatest,
      loadLatestConflict: cloudRecordSave.loadLatestConflict,
      localEditHref: "",
      localRequesting: false,
      localError: "",
      localAccessAction,
      requestLocalAccess,
      setQuery,
      submitQuery: (value?: string) => setDebouncedQuery(value ?? query),
      submitChapterSearch: (value: string) => {
        setQuery(value);
        setDebouncedQuery(value);
      },
      setDraft: setCloudDraft,
      select: (syncId: string | null) => { setCloudSelectedSyncId(syncId); setSelectedSyncId(syncId); },
      save: cloudRecordSave.save,
      deleteRecord: cloudRecordSave.deleteRecord,
      upgradeVersion: (options: { contentJsonOverride?: Record<string, unknown> } = {}) =>
        cloudRecordSave.save({ upgradeVersion: true, contentJsonOverride: options.contentJsonOverride }),
      createRecord: createCloudRecord,
    },
    mutateCloudStoryGraph,
    reloadCloudStoryGraph,
    requestLocalAccess,
  };
}

function isBrowseRecordType(value: string): value is CloudBrowseRecordType {
  return ["DOCUMENT", "PROJECT_DATA", "ENTITY", "IDEA", "MOTIF", "SKILL"].includes(value);
}

function isResourceScope(value: string): value is "GLOBAL" | "AUTHOR" | "PROJECT" {
  return value === "GLOBAL" || value === "AUTHOR" || value === "PROJECT";
}
