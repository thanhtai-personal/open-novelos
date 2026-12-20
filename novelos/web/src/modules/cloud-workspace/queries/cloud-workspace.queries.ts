import { queryOptions } from "@tanstack/react-query";
import { cloudWorkspaceService } from "@/modules/cloud-workspace/services/cloud-workspace.service";
import type { CloudBrowseRecordType } from "@/modules/workspace-sync/domain/workspace-sync.types";
import type { ResourceExplorerPageInput } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { sameRecordPageScope, sameResourceExplorerPageScope } from "@/modules/cloud-workspace/domain/cloud-record-page-state.mjs";
import {
  CLOUD_SNAPSHOT_STALE_TIME_MS,
  cloudSnapshotQueryKey,
} from "@/modules/workspace-sync/domain/cloud-snapshot-cache-policy.mjs";

export const cloudWorkspaceQueryKeys = {
  all: ["cloud-workspace"] as const,
  snapshot: (userId: string, projectId: string) =>
    cloudSnapshotQueryKey(userId, projectId),
  recordIndex: (userId: string, projectId: string) =>
    [...cloudWorkspaceQueryKeys.all, "record-index", userId, projectId] as const,
  resourceExplorerPages: (userId: string, projectId: string) =>
    [...cloudWorkspaceQueryKeys.all, "resource-explorer", userId, projectId] as const,
  recordStats: (userId: string, projectId: string) =>
    [...cloudWorkspaceQueryKeys.all, "record-stats", userId, projectId] as const,
  recordPages: (userId: string, projectId: string) =>
    [...cloudWorkspaceQueryKeys.all, "record-pages", userId, projectId] as const,
  recordPage: (userId: string, projectId: string, recordType: CloudBrowseRecordType, subtype: string, q: string, cursor: string | null, sort: string, limit: number, branch: string, status: string, tag: string, sceneType: string) =>
    [...cloudWorkspaceQueryKeys.recordPages(userId, projectId), recordType, subtype, q, cursor, sort, limit, branch, status, tag, sceneType] as const,
  recordDetail: (userId: string, projectId: string, recordType: CloudBrowseRecordType, syncId: string, branch: string) =>
    [...cloudWorkspaceQueryKeys.all, "record-detail", userId, projectId, recordType, syncId, branch] as const,
  storyGraph: (userId: string, projectId: string) =>
    [...cloudWorkspaceQueryKeys.all, "story-graph", userId, projectId] as const,
  storyGraphPages: (userId: string, projectId: string) =>
    [...cloudWorkspaceQueryKeys.all, "story-graph-pages", userId, projectId] as const,
  storyGraphPage: (userId: string, projectId: string, kind: string, cursor: string | null, snapshotId: string | null) =>
    [...cloudWorkspaceQueryKeys.storyGraphPages(userId, projectId), kind, cursor, snapshotId] as const,
};

export function cloudWorkspaceSnapshotQuery(userId: string | null, projectId: string, enabled = true) {
  return queryOptions({
    queryKey: cloudWorkspaceQueryKeys.snapshot(userId ?? "signed-out", projectId),
    queryFn: () => cloudWorkspaceService.snapshot(projectId),
    enabled: enabled && Boolean(userId && projectId),
    staleTime: CLOUD_SNAPSHOT_STALE_TIME_MS,
    refetchOnMount: true,
    refetchOnWindowFocus: false,
  });
}

export function cloudWorkspaceStoryGraphQuery(userId: string | null, projectId: string, enabled = true) {
  return queryOptions({
    queryKey: cloudWorkspaceQueryKeys.storyGraph(userId ?? "signed-out", projectId),
    queryFn: () => cloudWorkspaceService.storyGraph(projectId),
    enabled: enabled && Boolean(userId && projectId),
    staleTime: CLOUD_SNAPSHOT_STALE_TIME_MS,
    refetchOnMount: true,
    refetchOnWindowFocus: false,
  });
}

export function cloudWorkspaceStoryGraphPageQuery(
  userId: string | null,
  projectId: string,
  kind: "outline" | "chapter" | "foreshadow",
  cursor: string | null,
  snapshotId: string | null,
  enabled = true,
) {
  return queryOptions({
    queryKey: cloudWorkspaceQueryKeys.storyGraphPage(userId ?? "signed-out", projectId, kind, cursor, snapshotId),
    queryFn: () => cloudWorkspaceService.storyGraphPage(projectId, kind, cursor, snapshotId),
    enabled: enabled && Boolean(userId && projectId),
    staleTime: CLOUD_SNAPSHOT_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
}

export function cloudWorkspaceRecordPageQuery(
  userId: string | null,
  projectId: string,
  recordType: CloudBrowseRecordType,
  subtype: string,
  q: string,
  cursor: string | null,
  sort: "chapter-asc" | "chapter-desc" | undefined,
  limit = 10,
  enabled = true,
  branch?: "RAW",
  status?: string,
  tag?: string,
  sceneType?: string,
) {
  const queryKey = cloudWorkspaceQueryKeys.recordPage(userId ?? "signed-out", projectId, recordType, subtype, q, cursor, sort ?? "", limit, branch ?? "", status ?? "", tag ?? "", sceneType ?? "");
  return queryOptions({
    queryKey,
    queryFn: () => cloudWorkspaceService.recordPage(projectId, { recordType, subtype, q: q || undefined, cursor, sort, limit, branch, status, tag, sceneType }),
    // Keep the editor mounted while changing pages, but never show another
    // project, tab, search, or sort as placeholder content.
    placeholderData: (previousData, previousQuery) => {
      return sameRecordPageScope(previousQuery?.queryKey, queryKey)
        ? previousData : undefined;
    },
    enabled: enabled && Boolean(userId && projectId),
    staleTime: CLOUD_SNAPSHOT_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
}

export function cloudWorkspaceRecordDetailQuery(
  userId: string | null,
  projectId: string,
  recordType: CloudBrowseRecordType,
  syncId: string | null,
  branch: "CURRENT" | "RAW" | "EDIT" | "APPROVED" | "PUBLIC" | "WORKING" = "CURRENT",
  enabled = true,
) {
  return queryOptions({
    queryKey: cloudWorkspaceQueryKeys.recordDetail(userId ?? "signed-out", projectId, recordType, syncId ?? "none", branch),
    queryFn: () => cloudWorkspaceService.recordDetail(projectId, recordType, syncId!, branch),
    enabled: enabled && Boolean(userId && projectId && syncId),
    staleTime: CLOUD_SNAPSHOT_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
}

export function cloudWorkspaceRecordStatsQuery(userId: string | null, projectId: string, enabled = true) {
  return queryOptions({
    queryKey: cloudWorkspaceQueryKeys.recordStats(userId ?? "signed-out", projectId),
    queryFn: () => cloudWorkspaceService.recordStats(projectId),
    enabled: enabled && Boolean(userId && projectId),
    staleTime: CLOUD_SNAPSHOT_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
}

export function cloudWorkspaceRecordIndexQuery(userId: string | null, projectId: string, enabled = true) {
  return queryOptions({
    queryKey: cloudWorkspaceQueryKeys.recordIndex(userId ?? "signed-out", projectId),
    queryFn: () => cloudWorkspaceService.recordIndex(projectId),
    enabled: enabled && Boolean(userId && projectId),
    staleTime: CLOUD_SNAPSHOT_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
}

export function cloudWorkspaceResourceExplorerPageQuery(
  userId: string | null,
  projectId: string,
  input: ResourceExplorerPageInput,
  enabled = true,
) {
  const queryKey = [...cloudWorkspaceQueryKeys.resourceExplorerPages(userId ?? "signed-out", projectId), input];
  return queryOptions({
    queryKey,
    queryFn: () => cloudWorkspaceService.resourceExplorerPage(projectId, input),
    placeholderData: (previousData, previousQuery) =>
      sameResourceExplorerPageScope(previousQuery?.queryKey, queryKey) ? previousData : undefined,
    enabled: enabled && Boolean(userId && projectId),
    staleTime: CLOUD_SNAPSHOT_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
}
