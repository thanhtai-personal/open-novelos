import { cloudWorkspaceApi } from "@/modules/workspace-sync/api/cloud-workspace.api";
import {
  localWorkspaceApi,
  type LocalWorkspace,
} from "@/modules/workspace-sync/api/local-workspace.api";
import { isCloudSyncConflict } from "@/modules/workspace-sync/domain/cloud-api-error";
import { containsMergeConflictMarkers } from "@/modules/workspace-sync/domain/three-way-merge.mjs";
import type {
  ConflictResolution,
  ConflictResolutionResult,
  SyncMappingEntry,
  SyncPlanItem,
  SyncPreparation,
  WorkspaceSyncRecord,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
import {
  clearOnePendingMutation,
  clearSyncedMapping,
  markCloudMutationPending,
  persistSyncedMapping,
} from "@/modules/workspace-sync/services/sync-state.service";
import { hydrateCloudSyncItem, refreshSyncPlan } from "@/modules/workspace-sync/services/workspace-sync-prepare.service";
import { syncItemFingerprint } from "@/modules/workspace-sync/domain/sync-fingerprint";
import { shouldClearDirtySourceAfterAuthorResolution } from "@/modules/workspace-sync/domain/dirty-source-version.mjs";
import { conflictResolutionResult, finishCloudConflictResolution } from "@/modules/workspace-sync/services/conflict-resolution-result.service";
export async function resolveSyncConflict(input: {
  workspace: LocalWorkspace;
  preparation: SyncPreparation;
  syncId: string;
  resolution: ConflictResolution;
  mergedContent?: string;
}): Promise<ConflictResolutionResult> {
  if (input.resolution === "SKIP") {
    return conflictResolutionResult(input.syncId, "SKIPPED", 0, input.preparation.registry);
  }
  const fresh = await refreshSyncPlan(input.workspace, input.preparation);
  const item = fresh.plan.items.find((candidate) => candidate.syncId === input.syncId);
  const previewed = input.preparation.plan.items.find((candidate) => candidate.syncId === input.syncId);
  if (!item || !previewed || item.action !== "CONFLICT" || syncItemFingerprint(item) !== syncItemFingerprint(previewed)) {
    throw new Error(
      "Conflict đã thay đổi sau khi mở resolver. Hãy Preview lại trước khi Resolve.",
    );
  }
  if (input.resolution === "USE_LOCAL") {
    return resolveUsingLocal(input.workspace, fresh, item);
  }
  if (input.resolution === "USE_CLOUD") {
    return resolveUsingCloud(input.workspace, fresh, item);
  }
  return resolveMerged(input.workspace, fresh, item, input.mergedContent ?? "");
}
async function resolveUsingLocal(
  workspace: LocalWorkspace,
  preparation: SyncPreparation,
  item: SyncPlanItem,
): Promise<ConflictResolutionResult> {
  let registry = preparation.registry;
  if (!item.local) {
    if (!item.cloud || item.cloud.deleted) {
      registry = await clearSyncedMapping(workspace, registry, item.syncId);
      return clearDirtyAfterAuthorResolution(
        workspace,
        item.mapping?.localPath,
        conflictResolutionResult(item.syncId, "RESOLVED", 0, registry),
      );
    }
    registry = await markCloudMutationPending(workspace, registry);
    try {
      await cloudWorkspaceApi.deleteRecord(
        preparation.project.id,
        item.cloud,
        item.cloud.revision,
      );
    } catch (error) {
      if (isCloudSyncConflict(error)) {
        await clearOnePendingMutation(workspace, registry);
        throw error;
      }
      return conflictResolutionResult(
        item.syncId,
        "PARTIALLY_APPLIED",
        0,
        registry,
        "Không xác nhận được thao tác xóa Cloud. Mapping chưa được đánh dấu resolved.",
      );
    }
    registry = await clearSyncedMapping(workspace, registry, item.syncId);
    const result = await finishCloudConflictResolution(workspace, preparation.project.id, registry, item.syncId, 1);
    return clearDirtyAfterAuthorResolution(workspace, item.mapping?.localPath, result);
  }
  registry = await markCloudMutationPending(workspace, registry);
  try {
    const write = await cloudWorkspaceApi.upsertRecord(
      preparation.project.id,
      item.local,
      item.cloud?.revision,
    );
    if (write.contentHash !== item.local.contentHash) {
      return conflictResolutionResult(
        item.syncId,
        "PARTIALLY_APPLIED",
        1,
        registry,
        "Cloud đã nhận dữ liệu nhưng hash phản hồi không khớp Local.",
      );
    }
    registry = await persistSyncedMapping(
      workspace,
      registry,
      syncedMapping(item.local, write.cloudId, write.revision),
      item.local.contentMd,
    );
  } catch (error) {
    if (isCloudSyncConflict(error)) {
      await clearOnePendingMutation(workspace, registry);
      throw error;
    }
    return conflictResolutionResult(
      item.syncId,
      "PARTIALLY_APPLIED",
      0,
      registry,
      "Không xác nhận được Cloud write. Hãy Preview lại trước khi retry.",
    );
  }
  const result = await finishCloudConflictResolution(workspace, preparation.project.id, registry, item.syncId, 1);
  return clearDirtyAfterAuthorResolution(workspace, item.local.localPath ?? item.mapping?.localPath, result);
}
async function resolveUsingCloud(
  workspace: LocalWorkspace,
  preparation: SyncPreparation,
  item: SyncPlanItem,
): Promise<ConflictResolutionResult> {
  let registry = preparation.registry;
  if (!item.cloud || item.cloud.deleted) {
    const path = item.local?.localPath ?? item.mapping?.localPath;
    if (path) await localWorkspaceApi.deleteRecord(workspace, path, item.local?.contentMd ?? null);
    registry = await clearSyncedMapping(workspace, registry, item.syncId);
    return clearDirtyAfterAuthorResolution(
      workspace,
      path,
      conflictResolutionResult(item.syncId, "RESOLVED", 0, registry),
    );
  }

  const cloud = await hydrateCloudSyncItem(preparation.project.id, item);
  const local = await localWorkspaceApi.writeRecord(
    workspace,
    cloud,
    item.local?.localPath ?? item.mapping?.localPath,
    item.local?.contentMd ?? null,
  );
  if (local.contentHash !== cloud.contentHash) {
    return conflictResolutionResult(
      item.syncId,
      "PARTIALLY_APPLIED",
      0,
      registry,
      "Local file đã được ghi nhưng hash không khớp Cloud; chưa cập nhật base.",
    );
  }

  registry = await persistSyncedMapping(
    workspace,
    registry,
    syncedMapping(local, item.cloud.cloudId, item.cloud.revision),
    local.contentMd,
  );
  return clearDirtyAfterAuthorResolution(
    workspace,
    local.localPath ?? local.sourceRef,
    conflictResolutionResult(item.syncId, "RESOLVED", 0, registry),
  );
}

async function resolveMerged(
  workspace: LocalWorkspace,
  preparation: SyncPreparation,
  item: SyncPlanItem,
  mergedContent: string,
): Promise<ConflictResolutionResult> {
  if (!item.local || !item.cloud || item.cloud.deleted) {
    throw new Error("Merge chỉ áp dụng khi cả Local và Cloud đều còn nội dung.");
  }
  if (!mergedContent.trim()) {
    throw new Error("Merged result không được để trống.");
  }
  if (containsMergeConflictMarkers(mergedContent)) {
    throw new Error("Merged result vẫn còn conflict marker. Hãy chỉnh sửa trước khi Resolve.");
  }

  const merged = await parseMergedRecord(workspace, item, mergedContent);
  let registry = preparation.registry;
  registry = await markCloudMutationPending(workspace, registry);

  let cloudWrite;
  try {
    cloudWrite = await cloudWorkspaceApi.upsertRecord(
      preparation.project.id,
      merged,
      item.cloud.revision,
    );
  } catch (error) {
    if (isCloudSyncConflict(error)) {
      await clearOnePendingMutation(workspace, registry);
      throw error;
    }
    return conflictResolutionResult(
      item.syncId,
      "PARTIALLY_APPLIED",
      0,
      registry,
      "Không xác nhận được Cloud write; Local chưa bị ghi đè.",
    );
  }

  let local: WorkspaceSyncRecord;
  try {
    local = await localWorkspaceApi.writeRecord(
      workspace,
      merged,
      item.local.localPath ?? item.mapping?.localPath,
      item.local.contentMd,
    );
  } catch {
    return conflictResolutionResult(
      item.syncId,
      "PARTIALLY_APPLIED",
      1,
      registry,
      "Cloud đã cập nhật nhưng ghi Local thất bại. Conflict chưa được đánh dấu resolved.",
    );
  }

  if (
    local.contentHash !== merged.contentHash ||
    cloudWrite.contentHash !== merged.contentHash
  ) {
    return conflictResolutionResult(
      item.syncId,
      "PARTIALLY_APPLIED",
      1,
      registry,
      "Hai đầu chưa cùng hash sau Merge. Conflict chưa được đánh dấu resolved.",
    );
  }

  registry = await persistSyncedMapping(
    workspace,
    registry,
    syncedMapping(local, cloudWrite.cloudId, cloudWrite.revision),
    local.contentMd,
  );
  const result = await finishCloudConflictResolution(workspace, preparation.project.id, registry, item.syncId, 1);
  return clearDirtyAfterAuthorResolution(workspace, local.localPath ?? local.sourceRef, result);
}

async function clearDirtyAfterAuthorResolution(
  workspace: LocalWorkspace,
  sourceRef: string | undefined,
  result: ConflictResolutionResult,
): Promise<ConflictResolutionResult> {
  if (sourceRef && shouldClearDirtySourceAfterAuthorResolution(result.status)) {
    await localWorkspaceApi.clearSourceDirty(workspace, sourceRef);
  }
  return result;
}

async function parseMergedRecord(
  workspace: LocalWorkspace,
  item: SyncPlanItem,
  content: string,
): Promise<WorkspaceSyncRecord> {
  const template = item.local ?? item.cloud;
  if (!template) throw new Error("Conflict không có record để xác định Markdown type.");
  const sourceRef = item.local?.sourceRef ?? item.cloud?.sourceRef ?? template.sourceRef;
  const parsed = await localWorkspaceApi.parseRecord(sourceRef, content, item.syncId);
  if (!parsed?.syncId) {
    throw new Error("Merged Markdown không còn đúng format record của NovelOS.");
  }
  if (parsed.recordType !== template.recordType) {
    throw new Error(
      `Merged Markdown đổi record type từ ${template.recordType} sang ${parsed.recordType}.`,
    );
  }
  return parsed as WorkspaceSyncRecord;
}

function syncedMapping(
  record: WorkspaceSyncRecord,
  cloudId: string | undefined,
  cloudRevision: number | undefined,
): SyncMappingEntry {
  return {
    syncId: record.syncId,
    recordType: record.recordType,
    localPath: record.localPath ?? record.sourceRef,
    cloudId,
    baseHash: record.contentHash,
    cloudRevision,
    lastSyncedAt: new Date().toISOString(),
  };
}
