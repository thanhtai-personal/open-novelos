import type { RecentLocalWorkspace } from "./workspace-sync.types";

export type WorkspaceRestoreIssue = {
  code: "HANDLE_MISSING" | "PERMISSION_REQUIRED" | "WORKSPACE_UNAVAILABLE";
  workspaceId: string;
  name: string;
};

export function restoreWorkspaceSession<
  Handle,
  Workspace extends { manifest: { workspaceId: string } },
  Registry extends { remoteProjectId?: string },
>(input: {
  recents: RecentLocalWorkspace[];
  requestedCloudProjectId?: string;
  requestedLocalWorkspaceId?: string;
  activeLocalWorkspaceId?: string;
  loadHandle: (workspaceId: string) => Promise<Handle | null>;
  hasReadWritePermission: (handle: Handle) => Promise<boolean>;
  openWorkspace: (handle: Handle, expectedWorkspaceId: string) => Promise<Workspace>;
  readRegistry: (handle: Handle) => Promise<Registry>;
  rememberCloudProject: (workspaceId: string, projectId: string) => Promise<void>;
}): Promise<
  | { workspace: Workspace; registry: Registry; issue: null }
  | { workspace: null; registry: null; issue: WorkspaceRestoreIssue | null }
>;
