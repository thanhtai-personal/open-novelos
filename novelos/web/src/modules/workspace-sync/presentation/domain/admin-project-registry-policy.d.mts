import type {
  CloudWorkspaceSummary,
  WorkspaceOwnerTransferRequest,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
export type AdminProjectFilters = {
  query: string;
  ownership: "all" | "ownerless" | "owned";
  status: string;
};
export function filterAdminProjects(
  projects: readonly CloudWorkspaceSummary[],
  filters: AdminProjectFilters,
): CloudWorkspaceSummary[];
export function getOwnershipAction(project: CloudWorkspaceSummary): "assign" | "request-transfer";
export function pendingOwnerTransferFor(
  projectId: string,
  requests: readonly WorkspaceOwnerTransferRequest[],
): WorkspaceOwnerTransferRequest | undefined;
