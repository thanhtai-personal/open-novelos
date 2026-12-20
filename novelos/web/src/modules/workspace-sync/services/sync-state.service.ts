import { cloudWorkspaceApi } from "@/modules/workspace-sync/api/cloud-workspace.api";
import {
  localWorkspaceApi,
  type LocalWorkspace,
} from "@/modules/workspace-sync/api/local-workspace.api";
import type {
  SyncMappingEntry,
  SyncRegistry,
} from "@/modules/workspace-sync/domain/workspace-sync.types";

export async function persistSyncedMapping(
  workspace: LocalWorkspace,
  registry: SyncRegistry,
  mapping: SyncMappingEntry,
  baseContent: string,
): Promise<SyncRegistry> {
  await localWorkspaceApi.writeBase(
    workspace.handle,
    mapping.syncId,
    baseContent,
  );
  const next: SyncRegistry = {
    ...registry,
    mappings: {
      ...registry.mappings,
      [mapping.syncId]: mapping,
    },
  };
  await localWorkspaceApi.writeRegistry(workspace.handle, next);
  return next;
}

export async function clearSyncedMapping(
  workspace: LocalWorkspace,
  registry: SyncRegistry,
  syncId: string,
): Promise<SyncRegistry> {
  await localWorkspaceApi.removeBase(workspace.handle, syncId);
  const mappings = { ...registry.mappings };
  delete mappings[syncId];
  const next = { ...registry, mappings };
  await localWorkspaceApi.writeRegistry(workspace.handle, next);
  return next;
}

export async function markCloudMutationPending(
  workspace: LocalWorkspace,
  registry: SyncRegistry,
): Promise<SyncRegistry> {
  const next = {
    ...registry,
    pendingCloudCommitCount: (registry.pendingCloudCommitCount ?? 0) + 1,
  };
  await localWorkspaceApi.writeRegistry(workspace.handle, next);
  return next;
}

export async function clearOnePendingMutation(
  workspace: LocalWorkspace,
  registry: SyncRegistry,
): Promise<SyncRegistry> {
  const count = Math.max(0, (registry.pendingCloudCommitCount ?? 0) - 1);
  const next = {
    ...registry,
    pendingCloudCommitCount: count || undefined,
  };
  await localWorkspaceApi.writeRegistry(workspace.handle, next);
  return next;
}

export async function flushPendingCommit(
  workspace: LocalWorkspace,
  projectRef: string,
  registry: SyncRegistry,
): Promise<{ registry: SyncRegistry; knowledgeVersion?: number }> {
  const count = registry.pendingCloudCommitCount ?? 0;
  if (count === 0) return { registry };

  const payload = await cloudWorkspaceApi.commit(projectRef, count);
  const value = Number(payload.knowledgeVersion);
  const next = { ...registry, pendingCloudCommitCount: undefined };
  await localWorkspaceApi.writeRegistry(workspace.handle, next);
  return {
    registry: next,
    knowledgeVersion: Number.isFinite(value) ? value : undefined,
  };
}
