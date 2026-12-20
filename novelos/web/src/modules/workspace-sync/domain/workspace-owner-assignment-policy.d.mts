import type { AuthUser } from "../../auth/domain/auth.types";
import type { CloudWorkspaceSummary } from "./workspace-sync.types";

export function canAssignWorkspaceOwner(
  role: AuthUser["role"] | null | undefined,
): boolean;

export function listOwnerlessWorkspaceProjects(
  projects: CloudWorkspaceSummary[],
): CloudWorkspaceSummary[];
