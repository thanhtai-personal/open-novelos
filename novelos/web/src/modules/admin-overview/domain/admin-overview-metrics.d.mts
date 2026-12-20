import type {
  AuthorAccessRequest,
  ManagedUsersPage,
} from "@/modules/admin-users/domain/admin-user.types";
import type {
  CloudWorkspaceSummary,
  WorkspaceOwnerTransferRequest,
} from "@/modules/workspace-sync/domain/workspace-sync.types";

export function countPendingAccessRequests(
  requests: readonly AuthorAccessRequest[] | undefined,
): number | undefined;

export function countOwnerlessProjects(
  projects: readonly CloudWorkspaceSummary[] | undefined,
): number | undefined;

export function countPendingTransfers(
  requests: readonly WorkspaceOwnerTransferRequest[] | undefined,
): number | undefined;

export function countManagedUsers(
  page: ManagedUsersPage | undefined,
): number | undefined;
