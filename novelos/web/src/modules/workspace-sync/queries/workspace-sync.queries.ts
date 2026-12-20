import { queryOptions } from "@tanstack/react-query";
import { workspaceConnectionService } from "@/modules/workspace-sync/services/workspace-connection.service";
import {
  CLOUD_SNAPSHOT_STALE_TIME_MS,
  cloudSnapshotQueryKey,
} from "@/modules/workspace-sync/domain/cloud-snapshot-cache-policy.mjs";

export const workspaceSyncQueryKeys = {
  all: ["workspace-sync"] as const,
  cloudWorkspaces: (userId: string) =>
    [...workspaceSyncQueryKeys.all, "cloud-workspaces", userId] as const,
  cloudSnapshot: (userId: string, projectId: string) =>
    cloudSnapshotQueryKey(userId, projectId),
  assignableAuthors: (userId: string) =>
    [...workspaceSyncQueryKeys.all, "assignable-authors", userId] as const,
  adminRegistry: (userId: string) =>
    [...workspaceSyncQueryKeys.all, "admin-registry", userId] as const,
  ownerTransferRequests: (userId: string) =>
    [...workspaceSyncQueryKeys.all, "owner-transfer-requests", userId] as const,
  adminOwnerTransferRequests: (userId: string) =>
    [
      ...workspaceSyncQueryKeys.all,
      "admin-owner-transfer-requests",
      userId,
    ] as const,
};

export function workspaceAssignableAuthorsQuery(
  userId: string | null,
  enabled: boolean,
) {
  return queryOptions({
    queryKey: workspaceSyncQueryKeys.assignableAuthors(userId ?? "signed-out"),
    queryFn: () => workspaceConnectionService.listAssignableAuthors(),
    enabled: Boolean(userId && enabled),
    staleTime: 30_000,
  });
}

export function cloudWorkspaceListQuery(userId: string | null) {
  return queryOptions({
    queryKey: workspaceSyncQueryKeys.cloudWorkspaces(userId ?? "signed-out"),
    queryFn: () => workspaceConnectionService.listCloudWorkspaces(),
    enabled: Boolean(userId),
    staleTime: CLOUD_SNAPSHOT_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
}

export function adminCloudWorkspaceListQuery(
  userId: string | null,
  enabled: boolean,
) {
  return queryOptions({
    queryKey: workspaceSyncQueryKeys.adminRegistry(userId ?? "signed-out"),
    queryFn: () => workspaceConnectionService.listAdminCloudWorkspaces(),
    enabled: Boolean(userId && enabled),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

export function workspaceOwnerTransferRequestsQuery(
  userId: string | null,
  enabled: boolean,
) {
  return queryOptions({
    queryKey: workspaceSyncQueryKeys.ownerTransferRequests(
      userId ?? "signed-out",
    ),
    queryFn: () => workspaceConnectionService.listOwnerTransferRequests(),
    enabled: Boolean(userId && enabled),
    staleTime: 15_000,
  });
}

export function adminWorkspaceOwnerTransferRequestsQuery(
  userId: string | null,
  enabled: boolean,
) {
  return queryOptions({
    queryKey: workspaceSyncQueryKeys.adminOwnerTransferRequests(
      userId ?? "signed-out",
    ),
    queryFn: () => workspaceConnectionService.listAdminOwnerTransferRequests(),
    enabled: Boolean(userId && enabled),
    staleTime: 15_000,
  });
}

export function cloudWorkspaceSnapshotQuery(
  userId: string | null,
  projectId: string | null,
) {
  return queryOptions({
    queryKey: workspaceSyncQueryKeys.cloudSnapshot(
      userId ?? "signed-out",
      projectId ?? "none",
    ),
    queryFn: () =>
      workspaceConnectionService.readCloudWorkspace(projectId ?? ""),
    enabled: Boolean(userId && projectId),
    staleTime: CLOUD_SNAPSHOT_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  });
}
