import { cloudWorkspaceApi } from "@/modules/workspace-sync/api/cloud-workspace.api";
import {
  localWorkspaceApi,
  type LocalWorkspace,
} from "@/modules/workspace-sync/api/local-workspace.api";
import {
  CloudApiError,
  isCloudSyncConflict,
} from "@/modules/workspace-sync/domain/cloud-api-error";
import type {
  CloudRecordWriteResult,
  SyncExecutionResult,
  SyncExecutionProgress,
  SyncPlanItem,
  SyncPreparation,
  SyncRegistry,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
import {
  clearOnePendingMutation,
  clearSyncedMapping,
  flushPendingCommit,
  markCloudMutationPending,
  persistSyncedMapping,
} from "@/modules/workspace-sync/services/sync-state.service";
import { hydrateCloudSyncItem, refreshSyncPlan } from "@/modules/workspace-sync/services/workspace-sync-prepare.service";
import { syncPlanFingerprint } from "@/modules/workspace-sync/domain/sync-fingerprint";
import { noopMappingIsCurrent } from "@/modules/workspace-sync/domain/sync-planner.mjs";
import { selectLocalSaveExecutionItems, selectSyncExecutionItems, selectSyncMetadataRepairItems, syncExecutionProgress } from "@/modules/workspace-sync/domain/sync-execution-policy.mjs";
import { shouldSyncStoryGraph } from "@/modules/workspace-sync/domain/story-graph-sync-policy.mjs";
import { syncStoryGraphToCloud } from "@/modules/workspace-sync/services/story-graph-cloud-sync.service";

export async function executePreparedSync(
  workspace: LocalWorkspace,
  preparation: SyncPreparation,
  onProgress?: (progress: SyncExecutionProgress) => void,
  options: {
    localSaveSourceRefs?: string[];
    includeStoryGraph?: boolean;
    upgradeVersion?: boolean;
    revalidateBeforeExecute?: boolean;
  } = {},
): Promise<SyncExecutionResult> {
  const revalidateBeforeExecute = options.revalidateBeforeExecute !== false;
  const fresh = revalidateBeforeExecute
    ? await refreshSyncPlan(workspace, preparation)
    : preparation;
  if (revalidateBeforeExecute && syncPlanFingerprint(fresh.plan) !== syncPlanFingerprint(preparation.plan)) {
    throw new Error(
      "Local hoặc Cloud đã thay đổi sau Preview. Hãy Preview lại trước khi Sync.",
    );
  }

  let registry = fresh.registry;
  if ((registry.pendingCloudCommitCount ?? 0) > 0) {
    const pending = await flushPendingCommit(workspace, fresh.project.id, registry);
    registry = pending.registry;
  }

  const allExecutionItems = selectSyncExecutionItems(fresh.plan.items);
  const executionItems = options.localSaveSourceRefs
    ? selectLocalSaveExecutionItems(fresh.plan.items, options.localSaveSourceRefs)
    : allExecutionItems;
  const result: SyncExecutionResult = {
    completed: 0,
    skipped: fresh.plan.items.filter((item) => item.action === "SKIP").length +
      Math.max(0, allExecutionItems.length - executionItems.length),
    conflicts: fresh.plan.items.filter((item) => item.action === "CONFLICT"),
    partial: [],
    cloudChanges: 0,
    pendingCloudCommitCount: 0,
    failures: [],
  };

  onProgress?.(syncExecutionProgress(executionItems, 0));

  for (const [index, item] of executionItems.entries()) {
    try {
      if (item.action === "NOOP") {
        registry = await persistNoop(workspace, registry, item);
        result.completed += 1;
        continue;
      }

      if (
        item.action === "CREATE_CLOUD" ||
        item.action === "UPDATE_CLOUD"
      ) {
        registry = await markCloudMutationPending(workspace, registry);
        const write = await writeCloud(fresh.project.id, item, options.upgradeVersion);
        registry = await persistCloudWrite(workspace, registry, item, write);
        result.cloudChanges += 1;
        result.completed += 1;
        continue;
      }

      if (item.action === "DELETE_CLOUD") {
        registry = await markCloudMutationPending(workspace, registry);
        await deleteCloud(fresh.project.id, item);
        registry = await clearSyncedMapping(workspace, registry, item.syncId);
        result.cloudChanges += 1;
        result.completed += 1;
        continue;
      }

      if (item.action === "DELETE_LOCAL") {
        registry = await deleteLocal(workspace, registry, item);
        result.completed += 1;
        continue;
      }

      registry = await writeLocal(workspace, registry, fresh.project.id, item);
      result.completed += 1;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("LOCAL_SYNC_CONFLICT:")) {
        result.conflicts.push({ ...item, action: "CONFLICT", reason: "TARGET_CHANGED" });
        continue;
      }
      if (isCloudSyncConflict(error)) {
        registry = await clearOnePendingMutation(workspace, registry);
        result.conflicts.push({
          ...item,
          action: "CONFLICT",
          reason: "TARGET_CHANGED",
        });
        continue;
      }
      result.partial.push(item);
      result.failures.push({
        syncId: item.syncId,
        sourceRef: item.local?.sourceRef ?? item.cloud?.sourceRef ?? item.syncId,
        message: errorMessage(error),
      });
    } finally {
      onProgress?.(syncExecutionProgress(executionItems, index + 1));
    }
  }

  for (const item of selectSyncMetadataRepairItems(fresh.plan.items)) {
    try {
      registry = await persistNoop(workspace, registry, item);
    } catch (error) {
      result.partial.push(item);
      result.failures.push({
        syncId: item.syncId,
        sourceRef: item.local?.sourceRef ?? item.cloud?.sourceRef ?? item.syncId,
        message: errorMessage(error),
      });
    }
  }

  if (shouldSyncStoryGraph({
    direction: fresh.plan.direction,
    localSaveSourceRefs: options.localSaveSourceRefs,
    includeStoryGraph: options.includeStoryGraph,
    hasConflicts: result.conflicts.length > 0,
    hasPartial: result.partial.length > 0,
  })) {
    const graph = await syncStoryGraphToCloud(workspace, fresh.project.id, registry);
    registry = graph.registry;
    result.storyGraphSynced = graph.synced;
    result.storyGraphUnchanged = graph.unchanged;
    result.storyGraphError = graph.error;
    if (graph.changed) result.cloudChanges += 1;
  }

  if ((registry.pendingCloudCommitCount ?? 0) > 0) {
    try {
      const commit = await flushPendingCommit(
        workspace,
        fresh.project.id,
        registry,
      );
      registry = commit.registry;
      result.committedKnowledgeVersion = commit.knowledgeVersion;
    } catch (error) {
      result.commitError = errorMessage(error);
    }
  }

  result.pendingCloudCommitCount = registry.pendingCloudCommitCount ?? 0;
  return result;
}

export async function retryPendingCloudCommit(
  workspace: LocalWorkspace,
  projectRef: string,
): Promise<number | undefined> {
  const registry = await localWorkspaceApi.readRegistry(workspace.handle);
  if ((registry.pendingCloudCommitCount ?? 0) === 0) return undefined;
  const result = await flushPendingCommit(workspace, projectRef, registry);
  return result.knowledgeVersion;
}

async function deleteCloud(
  projectRef: string,
  item: SyncPlanItem,
): Promise<void> {
  if (!item.cloud || item.cloud.deleted) {
    throw new Error("Sync plan thiếu Cloud record cần xóa.");
  }
  await cloudWorkspaceApi.deleteRecord(
    projectRef,
    item.cloud,
    item.cloud.revision,
  );
}

async function deleteLocal(
  workspace: LocalWorkspace,
  registry: SyncRegistry,
  item: SyncPlanItem,
): Promise<SyncRegistry> {
  const path = item.local?.localPath ?? item.mapping?.localPath;
  if (!item.local || !path) {
    throw new Error("Sync plan thiếu Local record cần xóa.");
  }
  await localWorkspaceApi.deleteRecord(workspace, path, item.local.contentMd);
  return clearSyncedMapping(workspace, registry, item.syncId);
}

async function writeCloud(
  projectRef: string,
  item: SyncPlanItem,
  upgradeVersion = false,
): Promise<CloudRecordWriteResult> {
  if (!item.local) throw new Error("Sync plan thiếu Local record.");
  const expectedRevision =
    item.action === "UPDATE_CLOUD" ? item.cloud?.revision : undefined;
  return cloudWorkspaceApi.upsertRecord(
    projectRef,
    item.local,
    expectedRevision,
    { upgradeVersion },
  );
}

async function persistCloudWrite(
  workspace: LocalWorkspace,
  registry: SyncRegistry,
  item: SyncPlanItem,
  write: CloudRecordWriteResult,
): Promise<SyncRegistry> {
  if (!item.local) throw new Error("Sync plan thiếu Local record.");
  if (item.local.contentHash !== write.contentHash) {
    throw new Error("Cloud hash không khớp Local sau khi ghi.");
  }

  const next = await persistSyncedMapping(workspace, registry, {
    syncId: item.syncId,
    recordType: item.local.recordType,
    localPath: item.local.localPath ?? item.local.sourceRef,
    cloudId: write.cloudId,
    baseHash: write.contentHash,
    cloudRevision: write.revision,
    lastSyncedAt: new Date().toISOString(),
  }, item.local.contentMd);
  // A regular Local → Cloud save mirrors the current edit, but does not mean
  // AI has reconciled the dirty version. Keep its baseline/current overlay.
  return next;
}

async function writeLocal(
  workspace: LocalWorkspace,
  registry: SyncRegistry,
  projectId: string,
  item: SyncPlanItem,
): Promise<SyncRegistry> {
  if (!item.cloud || item.cloud.deleted) {
    throw new Error("Sync plan thiếu Cloud record đang tồn tại.");
  }

  // Fetch one verified version immediately before the local write; no
  // thousand-record prefetch during Preview or before Sync execution.
  const cloud = await hydrateCloudSyncItem(projectId, item);
  const targetPath = item.local?.localPath ?? item.mapping?.localPath ?? cloud.sourceRef;
  if (await localWorkspaceApi.readSourceDirty(workspace, targetPath)) {
    throw new Error(`LOCAL_SYNC_CONFLICT:DIRTY_AUTHOR_EDIT:${targetPath}`);
  }

  const local = await localWorkspaceApi.writeRecord(
    workspace,
    cloud,
    targetPath,
    item.local?.contentMd ?? null,
  );
  if (local.contentHash !== cloud.contentHash) {
    throw new Error("Local hash không khớp Cloud sau khi ghi.");
  }

  return persistSyncedMapping(workspace, registry, {
    syncId: item.syncId,
    recordType: item.cloud.recordType,
    localPath: local.localPath ?? local.sourceRef,
    cloudId: cloud.cloudId,
    baseHash: cloud.contentHash,
    cloudRevision: cloud.revision,
    lastSyncedAt: new Date().toISOString(),
  }, local.contentMd);
}

async function persistNoop(
  workspace: LocalWorkspace,
  registry: SyncRegistry,
  item: SyncPlanItem,
): Promise<SyncRegistry> {
  if (noopMappingIsCurrent(item)) return registry;
  if (item.local && item.cloud && !item.cloud.deleted) {
    return persistSyncedMapping(workspace, registry, {
      syncId: item.syncId,
      recordType: item.local.recordType,
      localPath: item.local.localPath ?? item.local.sourceRef,
      cloudId: item.cloud.cloudId,
      baseHash: item.local.contentHash,
      cloudRevision: item.cloud.revision,
      lastSyncedAt: new Date().toISOString(),
    }, item.local.contentMd);
  }

  if (!item.local && (!item.cloud || item.cloud.deleted)) {
    return clearSyncedMapping(workspace, registry, item.syncId);
  }

  return registry;
}

function errorMessage(error: unknown): string {
  if (error instanceof CloudApiError || error instanceof Error) {
    return error.message;
  }
  return "Không commit được Cloud knowledge version.";
}
