import type { RecentLocalWorkspace } from "./workspace-sync.types";

export function orderWorkspaceRestoreCandidates(
  recents: RecentLocalWorkspace[],
  requestedCloudProjectId?: string,
  requestedLocalWorkspaceId?: string,
  activeLocalWorkspaceId?: string,
): RecentLocalWorkspace[];

export function rememberedWorkspaceForProject(
  recents: RecentLocalWorkspace[],
  requestedCloudProjectId?: string,
  requestedLocalWorkspaceId?: string,
): RecentLocalWorkspace | null;
