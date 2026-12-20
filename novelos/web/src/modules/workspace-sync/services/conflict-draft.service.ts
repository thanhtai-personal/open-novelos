import { stripNovelOsSyncId } from "@story-markdown/markdown-utils.mjs";
import { localWorkspaceApi, type LocalWorkspace } from "@/modules/workspace-sync/api/local-workspace.api";
import { createThreeWayMerge } from "@/modules/workspace-sync/domain/three-way-merge.mjs";
import { hydrateCloudSyncItem } from "@/modules/workspace-sync/services/workspace-sync-prepare.service";
import type {
  ConflictDraft,
  SyncPlanItem,
} from "@/modules/workspace-sync/domain/workspace-sync.types";

export async function createConflictDraft(
  workspace: LocalWorkspace,
  item: SyncPlanItem,
  projectId: string,
): Promise<ConflictDraft> {
  if (item.action !== "CONFLICT") {
    throw new Error("Sync item không phải conflict.");
  }

  const base = await localWorkspaceApi.readBase(workspace.handle, item.syncId);
  const baseContent = stripNovelOsSyncId(base ?? "");
  const localContent = stripNovelOsSyncId(item.local?.contentMd ?? "");
  // A conflict detail is read only when its owner opens the resolver.
  const cloud = item.cloud && !item.cloud.deleted
    ? await hydrateCloudSyncItem(projectId, item)
    : null;
  const cloudContent = stripNovelOsSyncId(cloud?.contentMd ?? "");
  const merge = createThreeWayMerge(baseContent, localContent, cloudContent);

  return {
    syncId: item.syncId,
    baseContent,
    localContent,
    cloudContent,
    mergedContent: merge.mergedContent,
    hasUnresolvedMarkers: merge.hasUnresolvedMarkers,
  };
}
