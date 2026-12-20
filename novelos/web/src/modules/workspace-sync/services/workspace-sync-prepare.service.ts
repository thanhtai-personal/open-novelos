import { normalizeSourceRef } from "@story-markdown/sync-record.mjs";
import { cloudWorkspaceApi } from "@/modules/workspace-sync/api/cloud-workspace.api";
import {
  localWorkspaceApi,
  type LocalWorkspace,
} from "@/modules/workspace-sync/api/local-workspace.api";
import { buildSyncPlan } from "@/modules/workspace-sync/domain/sync-planner.mjs";
import { hydrateSyncManifestRecords } from "@/modules/workspace-sync/domain/sync-manifest-hydration.mjs";
import { CloudApiError } from "@/modules/workspace-sync/domain/cloud-api-error";
import type {
  CloudSnapshot,
  RawLocalRecord,
  SyncDirection,
  SyncPreparation,
  SyncPlanItem,
  SyncRegistry,
  WorkspaceSyncRecord,
} from "@/modules/workspace-sync/domain/workspace-sync.types";

export async function prepareWorkspaceSync(
  workspace: LocalWorkspace,
  projectRef: string,
  direction: SyncDirection,
  force = false,
): Promise<SyncPreparation> {
  const [snapshot, rawLocalRecords, currentRegistry] = await Promise.all([
    readCloudSyncManifest(projectRef),
    localWorkspaceApi.scan(workspace),
    localWorkspaceApi.readRegistry(workspace.handle),
  ]);

  const registry = bindRegistry(currentRegistry, snapshot);
  assertUniqueLocalSyncIds(rawLocalRecords);

  const identity = await ensureInitialLocalIdentities(
    workspace,
    rawLocalRecords,
    snapshot,
    registry,
  );
  assertUniqueLocalSyncIds(identity.records);

  await localWorkspaceApi.writeRegistry(workspace.handle, registry);

  const planned = buildSyncPlan({
    direction, localRecords: identity.records, cloudRecords: snapshot.records,
    mappings: registry.mappings, force,
  });
  // PERF-03: Preview uses metadata and canonical hashes ONLY. Downloading
  // every body here would turn a 10,000-record preview into 10,000 HTTP reads.
  return {
    project: snapshot.project,
    plan: planned,
    registry,
    linkedLocalRecords: identity.linked,
  };
}

/**
 * Load exactly one Cloud content body at the point a write/conflict resolver
 * actually needs it. A stale manifest hash/revision stops the operation.
 */
export async function hydrateCloudSyncItem(
  projectRef: string,
  item: SyncPlanItem,
): Promise<WorkspaceSyncRecord> {
  if (!item.cloud || item.cloud.deleted) throw new Error("CLOUD_SYNC_RECORD_NOT_FOUND");
  if (!["CREATE_LOCAL", "UPDATE_LOCAL", "CONFLICT"].includes(item.action)) {
    throw new Error("CLOUD_SYNC_DETAIL_NOT_REQUIRED");
  }
  const results = await hydrateSyncManifestRecords(
    [item.cloud], [item],
    (record) => cloudWorkspaceApi.recordDetail(
      projectRef, record.recordType, record.syncId,
      record.versionKind === "RAW" ? "RAW" : "CURRENT",
    ),
  );
  const detail = results[0];
  if (!detail) throw new Error("CLOUD_SYNC_RECORD_CONTENT_UNAVAILABLE");
  return detail;
}

async function readCloudSyncManifest(projectRef: string): Promise<CloudSnapshot> {
  // Do not silently download every author manuscript for version skew.
  try {
    return await cloudWorkspaceApi.manifest(projectRef);
  } catch (cause) {
    if (cause instanceof CloudApiError && cause.status === 404) {
      throw new Error("CLOUD_SYNC_MANIFEST_SERVER_UPGRADE_REQUIRED");
    }
    throw cause;
  }
}

export async function refreshSyncPlan(
  workspace: LocalWorkspace,
  preparation: SyncPreparation,
): Promise<SyncPreparation> {
  return prepareWorkspaceSync(
    workspace,
    preparation.project.id,
    preparation.plan.direction,
    preparation.plan.force ?? false,
  );
}

function bindRegistry(
  registry: SyncRegistry,
  snapshot: CloudSnapshot,
): SyncRegistry {
  if (
    registry.remoteProjectId &&
    registry.remoteProjectId !== snapshot.project.id
  ) {
    throw new Error(
      "Local Workspace đang liên kết với Cloud project khác. Hãy mở đúng project đã liên kết.",
    );
  }

  registry.remoteProjectId = snapshot.project.id;
  registry.remoteProjectSyncId = snapshot.project.syncId;
  return registry;
}

async function ensureInitialLocalIdentities(
  workspace: LocalWorkspace,
  records: RawLocalRecord[],
  snapshot: CloudSnapshot,
  registry: SyncRegistry,
): Promise<{ records: WorkspaceSyncRecord[]; linked: number }> {
  const usedSyncIds = new Set(
    records
      .map((record) => record.syncId)
      .filter((syncId): syncId is string => Boolean(syncId)),
  );
  const mappingByPath = mappingIndexByPath(registry);
  const cloudBySource = cloudIndexBySource(snapshot.records);
  const normalized: RawLocalRecord[] = [];
  let linked = 0;

  for (const record of records) {
    if (record.syncId) {
      normalized.push(record);
      continue;
    }

    const mappingSyncId = record.localPath
      ? mappingByPath.get(normalizeSourceRef(record.localPath))
      : undefined;
    const cloudSyncId = mappingSyncId ?? uniqueCloudSyncId(record, cloudBySource);
    if (!cloudSyncId || usedSyncIds.has(cloudSyncId)) {
      normalized.push(record);
      continue;
    }

    normalized.push(
      await localWorkspaceApi.replaceSyncId(workspace, record, cloudSyncId),
    );
    usedSyncIds.add(cloudSyncId);
    linked += 1;
  }

  return {
    records: await localWorkspaceApi.ensureSyncIds(workspace, normalized),
    linked,
  };
}

function mappingIndexByPath(registry: SyncRegistry): Map<string, string> {
  const output = new Map<string, string>();
  for (const mapping of Object.values(registry.mappings)) {
    if (!mapping.localPath) continue;
    const path = normalizeSourceRef(mapping.localPath);
    if (!output.has(path)) output.set(path, mapping.syncId);
  }
  return output;
}

function cloudIndexBySource(
  records: WorkspaceSyncRecord[],
): Map<string, WorkspaceSyncRecord[]> {
  const output = new Map<string, WorkspaceSyncRecord[]>();
  for (const record of records) {
    if (record.deleted) continue;
    const key = sourceKey(record.recordType, record.sourceRef);
    output.set(key, [...(output.get(key) ?? []), record]);
  }
  return output;
}

function uniqueCloudSyncId(
  local: RawLocalRecord,
  bySource: Map<string, WorkspaceSyncRecord[]>,
): string | undefined {
  const candidates = bySource.get(sourceKey(local.recordType, local.sourceRef));
  return candidates?.length === 1 ? candidates[0]?.syncId : undefined;
}

function sourceKey(recordType: string, sourceRef: string): string {
  return `${recordType}:${normalizeSourceRef(sourceRef).toLocaleLowerCase()}`;
}

function assertUniqueLocalSyncIds(records: RawLocalRecord[]): void {
  const bySyncId = new Map<string, string>();
  for (const record of records) {
    if (!record.syncId) continue;
    const current = record.localPath ?? record.sourceRef;
    const previous = bySyncId.get(record.syncId);
    if (previous && previous !== current) {
      throw new Error(
        `Hai file Local đang dùng cùng syncId ${record.syncId}: ${previous} và ${current}.`,
      );
    }
    bySyncId.set(record.syncId, current);
  }
}
