import { useQuery } from "@tanstack/react-query";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { MANAGED_USERS_PAGE_SIZE } from "@/modules/admin-users/domain/admin-user.types";
import { adminUserService } from "@/modules/admin-users/services/admin-user.service";
import {
  adminCloudWorkspaceListQuery,
  adminWorkspaceOwnerTransferRequestsQuery,
} from "@/modules/workspace-sync/queries/workspace-sync.queries";
import {
  countManagedUsers,
  countOwnerlessProjects,
  countPendingAccessRequests,
  countPendingTransfers,
} from "@/modules/admin-overview/domain/admin-overview-metrics.mjs";

export function useAdminOverviewData() {
  const { user } = useWorkspaceAccount();
  const enabled = user.role === "admin";
  const userId = user.id;

  const accessRequests = useQuery({
    queryKey: ["admin-overview", "access-requests", userId],
    queryFn: adminUserService.listAuthorAccessRequests,
    enabled,
    staleTime: 15_000,
    retry: 1,
  });
  const managedUsers = useQuery({
    queryKey: ["admin-overview", "user-total", userId],
    queryFn: () => adminUserService.listManagedUsers(1, MANAGED_USERS_PAGE_SIZE),
    enabled,
    staleTime: 30_000,
    retry: 1,
  });
  const projects = useQuery(adminCloudWorkspaceListQuery(userId, enabled));
  const transfers = useQuery(adminWorkspaceOwnerTransferRequestsQuery(userId, enabled));

  const metrics = {
    access: {
      count: countPendingAccessRequests(accessRequests.data),
      loading: accessRequests.isPending || accessRequests.isFetching,
      error: Boolean(accessRequests.error),
    },
    ownerless: {
      count: countOwnerlessProjects(projects.data),
      loading: projects.isPending || projects.isFetching,
      error: Boolean(projects.error),
    },
    transfers: {
      count: countPendingTransfers(transfers.data),
      loading: transfers.isPending || transfers.isFetching,
      error: Boolean(transfers.error),
    },
    users: {
      count: countManagedUsers(managedUsers.data),
      loading: managedUsers.isPending || managedUsers.isFetching,
      error: Boolean(managedUsers.error),
    },
  };

  return {
    metrics,
    refreshing: accessRequests.isFetching || managedUsers.isFetching
      || projects.isFetching || transfers.isFetching,
    refresh: async () => {
      await Promise.all([
        accessRequests.refetch(),
        managedUsers.refetch(),
        projects.refetch(),
        transfers.refetch(),
      ]);
    },
  };
}
