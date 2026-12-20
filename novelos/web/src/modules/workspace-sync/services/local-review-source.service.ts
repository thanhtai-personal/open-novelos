import { localWorkspaceApi } from "@/modules/workspace-sync/api/local-workspace.api";
import { findLocalMappingForCloudTarget } from "@/modules/workspace-sync/domain/local-review-source-policy.mjs";
import type { LocalReviewSource } from "@/modules/workspace-sync/domain/local-review-source.types";
import { workspaceConnectionService } from "@/modules/workspace-sync/services/workspace-connection.service";

export type { LocalReviewSource };

export async function loadLocalReviewSource(
  remoteProjectId: string,
  cloudTargetId: string,
): Promise<LocalReviewSource> {
  try {
    const restored = await workspaceConnectionService.restoreRecentLocalWorkspace(remoteProjectId);
    if (!restored.workspace || !restored.registry) {
      if (restored.issue?.code === "PERMISSION_REQUIRED") {
        return { status: "PERMISSION_REQUIRED", workspaceName: restored.issue.name };
      }
      return { status: "NOT_LINKED" };
    }

    const mapping = findLocalMappingForCloudTarget(restored.registry.mappings, cloudTargetId);
    if (!mapping?.localPath) return { status: "NOT_MAPPED" };

    const content = await localWorkspaceApi.readSourceContent(restored.workspace, mapping.localPath);
    if (content === null) return { status: "MISSING", sourceRef: mapping.localPath };
    const dirty = await localWorkspaceApi.readSourceDirty(restored.workspace, mapping.localPath);
    return {
      status: "FOUND",
      sourceRef: mapping.localPath,
      content,
      dirty: Boolean(dirty),
    };
  } catch (cause) {
    return {
      status: "UNAVAILABLE",
      message: cause instanceof Error ? cause.message : "Could not read the Local review source.",
    };
  }
}
