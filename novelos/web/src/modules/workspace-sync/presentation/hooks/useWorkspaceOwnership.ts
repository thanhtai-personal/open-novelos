import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { canAssignWorkspaceOwner } from "@/modules/workspace-sync/domain/workspace-owner-assignment-policy.mjs";
import {
  adminCloudWorkspaceListQuery,
  adminWorkspaceOwnerTransferRequestsQuery,
  workspaceAssignableAuthorsQuery,
  workspaceOwnerTransferRequestsQuery,
  workspaceSyncQueryKeys,
} from "@/modules/workspace-sync/queries/workspace-sync.queries";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { workspaceConnectionService } from "@/modules/workspace-sync/services/workspace-connection.service";

export function useWorkspaceOwnership() {
  const account = useWorkspaceAccount();
  const queryClient = useQueryClient();
  const canAssignOwners = canAssignWorkspaceOwner(account.user.role);
  const authorsQuery = useQuery(
    workspaceAssignableAuthorsQuery(account.user.id, canAssignOwners),
  );
  const adminProjectsQuery = useQuery(
    adminCloudWorkspaceListQuery(account.user.id, canAssignOwners),
  );
  const transferRequestsQuery = useQuery(
    workspaceOwnerTransferRequestsQuery(
      account.user.id,
      account.user.role === "editor" || account.user.role === "admin",
    ),
  );
  const adminTransferRequestsQuery = useQuery(
    adminWorkspaceOwnerTransferRequestsQuery(account.user.id, canAssignOwners),
  );
  const requestTransferMutation = useMutation({
    mutationFn: ({
      projectRef,
      requestedOwnerUserId,
    }: {
      projectRef: string;
      requestedOwnerUserId: string;
    }) =>
      workspaceConnectionService.requestOwnerTransfer(
        projectRef,
        requestedOwnerUserId,
      ),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: workspaceSyncQueryKeys.all }),
  });
  const decideTransferMutation = useMutation({
    mutationFn: ({
      requestId,
      decision,
    }: {
      requestId: string;
      decision: "APPROVE" | "REJECT";
    }) => workspaceConnectionService.decideOwnerTransfer(requestId, decision),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: workspaceSyncQueryKeys.all }),
  });

  return {
    currentUser: account.user,
    canAssignOwners,
    assignableAuthors: authorsQuery.data ?? [],
    authorsLoading: authorsQuery.isFetching,
    adminProjects: adminProjectsQuery.data ?? [],
    adminProjectsLoading: adminProjectsQuery.isFetching,
    ownerTransferRequests: transferRequestsQuery.data ?? [],
    ownerTransferRequestsLoading: transferRequestsQuery.isFetching,
    adminOwnerTransferRequests: adminTransferRequestsQuery.data ?? [],
    ownerTransferBusy:
      requestTransferMutation.isPending || decideTransferMutation.isPending,
    requestOwnerTransfer: requestTransferMutation.mutateAsync,
    decideOwnerTransfer: decideTransferMutation.mutateAsync,
    error:
      authorsQuery.error ??
      adminProjectsQuery.error ??
      transferRequestsQuery.error ??
      adminTransferRequestsQuery.error ??
      requestTransferMutation.error ??
      decideTransferMutation.error ??
      null,
  };
}
