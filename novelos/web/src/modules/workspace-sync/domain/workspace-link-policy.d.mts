import type { WorkspaceMode } from "@/modules/cloud-workspace/domain/workspace-mode.mjs";

export interface WorkspaceLinkState {
  localWorkspaceId: string | null;
  cloudProjectId: string | null;
  linkedCloudProjectId: string | null;
}

export function resolveWorkspaceMode(
  state: WorkspaceLinkState,
): WorkspaceMode | null;

export function canPreviewWorkspaceSync(state: WorkspaceLinkState): boolean;
