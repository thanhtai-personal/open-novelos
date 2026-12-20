import type { ConflictResolutionResult, SyncRegistry } from "@/modules/workspace-sync/domain/workspace-sync.types";
import type { LocalWorkspace } from "@/modules/workspace-sync/api/local-workspace.api";
import { flushPendingCommit } from "@/modules/workspace-sync/services/sync-state.service";

export function conflictResolutionResult(
  syncId: string,
  status: ConflictResolutionResult["status"],
  cloudChanges: number,
  registry: SyncRegistry,
  message?: string,
): ConflictResolutionResult {
  return {
    syncId,
    status,
    cloudChanges,
    pendingCloudCommitCount: registry.pendingCloudCommitCount ?? 0,
    message,
  };
}

export async function finishCloudConflictResolution(
  workspace: LocalWorkspace,
  projectRef: string,
  registry: SyncRegistry,
  syncId: string,
  cloudChanges: number,
): Promise<ConflictResolutionResult> {
  try {
    const commit = await flushPendingCommit(workspace, projectRef, registry);
    return {
      ...conflictResolutionResult(syncId, "RESOLVED", cloudChanges, commit.registry),
      knowledgeVersion: commit.knowledgeVersion,
    };
  } catch (error) {
    return conflictResolutionResult(
      syncId,
      "RESOLVED",
      cloudChanges,
      registry,
      `Conflict đã resolve nhưng Cloud knowledgeVersion chưa commit: ${error instanceof Error ? error.message : "Unknown Cloud commit error"}`,
    );
  }
}
