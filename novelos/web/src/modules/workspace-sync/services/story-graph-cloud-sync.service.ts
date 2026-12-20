import { cloudWorkspaceApi } from "@/modules/workspace-sync/api/cloud-workspace.api";
import { localWorkspaceApi, type LocalWorkspace } from "@/modules/workspace-sync/api/local-workspace.api";
import type { SyncRegistry } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { needsStoryGraphUpload } from "@/modules/workspace-sync/domain/story-graph-upload.mjs";
import { markCloudMutationPending } from "@/modules/workspace-sync/services/sync-state.service";

export async function syncStoryGraphToCloud(
  workspace: LocalWorkspace,
  projectId: string,
  registry: SyncRegistry,
): Promise<{
  registry: SyncRegistry;
  synced: boolean;
  changed: boolean;
  unchanged: boolean;
  error?: string;
}> {
  try {
    const localGraph = await localWorkspaceApi.readStoryGraph(workspace);
    if (!localGraph) throw new Error("Local story graph could not be read for Cloud sync.");

    const cloudGraph = await cloudWorkspaceApi.storyGraphMetadata(projectId);
    if (!needsStoryGraphUpload(localGraph.contentHash, cloudGraph?.contentHash ?? null)) {
      return { registry, synced: true, changed: false, unchanged: true };
    }

    const write = await cloudWorkspaceApi.uploadStoryGraph(
      projectId,
      localGraph.graph,
      localGraph.contentHash,
      { expectedActiveSnapshotId: cloudGraph?.snapshotId ?? null },
    );
    const nextRegistry = write.changed
      ? await markCloudMutationPending(workspace, registry)
      : registry;
    return { registry: nextRegistry, synced: write.outlineGraphSync?.synced !== false,
      changed: write.changed, unchanged: false,
      ...(write.outlineGraphSync?.synced === false
        ? { error: write.outlineGraphSync.warning ?? 'Story Graph reconciliation is pending.' }
        : {}),
    };
  } catch (error) {
    return {
      registry,
      synced: false,
      changed: false,
      unchanged: false,
      error: error instanceof Error ? error.message : "Cloud story graph sync failed.",
    };
  }
}
