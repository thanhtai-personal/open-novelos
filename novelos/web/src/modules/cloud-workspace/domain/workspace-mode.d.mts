export type WorkspaceMode =
  | { kind: "local"; projectId: string }
  | { kind: "cloud"; projectId: string }
  | {
      kind: "linked";
      localWorkspaceId: string;
      cloudProjectId: string;
    };

export function workspaceProjectHref(mode: WorkspaceMode): string;

export function isCloudProjectId(projectId: string): boolean;

export function cloudProjectSyncHref(cloudProjectId: string): string;

export function workspaceSyncBackHref(cloudProjectId?: string): string;

export type CloudProjectIdentity = {
  id: string;
  syncId: string;
  slug: string;
};

export type LocalProjectIdentity = {
  id: string;
  name?: string;
  workspaceId?: string;
  remoteProjectId?: string;
};

export function preferredLocalProject<T extends LocalProjectIdentity>(
  cloudProject: CloudProjectIdentity,
  localProjects: T[],
): T | null;
