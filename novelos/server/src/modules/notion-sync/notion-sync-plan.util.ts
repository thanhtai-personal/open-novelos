import type { WorkspaceStorageRecord } from '@server/root/shared/story-markdown/workspace-storage-record.mjs';

export type NotionManifestRecord = {
  syncId: string;
  pageId: string;
  contentHash: string;
  lastEditedAt?: string | null;
  managed?: boolean;
};

export type NotionRemoteRecord = {
  pageId: string;
  managed: boolean;
  safeToSync: boolean;
  lastEditedAt: string | null;
  record: WorkspaceStorageRecord;
};

export type NotionSyncAction = {
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'NOOP' | 'CONFLICT';
  syncId: string;
  title: string;
};

export type NotionSyncPlan = {
  actions: NotionSyncAction[];
  conflicts: Array<{ syncId: string; reason: string }>;
};

export function buildNotionPushPlan(
  cloudRecords: WorkspaceStorageRecord[],
  remote: NotionRemoteRecord[],
  base: Map<string, NotionManifestRecord>,
): NotionSyncPlan {
  const actions: NotionSyncAction[] = [];
  const conflicts: NotionSyncPlan['conflicts'] = [];
  const duplicateIds = duplicateSyncIds(remote);
  for (const syncId of duplicateIds) {
    const duplicate = remote.find((entry) => entry.record.syncId === syncId)!;
    addConflict(
      actions,
      conflicts,
      syncId,
      duplicate.record.title,
      'NOTION_DUPLICATE_SYNC_ID',
    );
  }
  const remoteById = new Map(
    remote.map((entry) => [entry.record.syncId, entry]),
  );
  for (const record of cloudRecords) {
    if (duplicateIds.has(record.syncId)) continue;
    const target = remoteById.get(record.syncId);
    const baseRecord = base.get(record.syncId);
    if (record.deleted) {
      if (!target || !baseRecord) continue;
      if (target.record.contentHash !== baseRecord.contentHash) {
        addConflict(
          actions,
          conflicts,
          record.syncId,
          record.title,
          'NOTION_CHANGED_BEFORE_DELETE',
        );
      } else
        actions.push({
          action: 'DELETE',
          syncId: record.syncId,
          title: record.title,
        });
      continue;
    }
    if (!target) {
      if (baseRecord) {
        addConflict(
          actions,
          conflicts,
          record.syncId,
          record.title,
          'NOTION_PAGE_MISSING',
        );
      } else
        actions.push({
          action: 'CREATE',
          syncId: record.syncId,
          title: record.title,
        });
    } else if (!target.safeToSync) {
      addConflict(
        actions,
        conflicts,
        record.syncId,
        record.title,
        'NOTION_CONTENT_UNSUPPORTED',
      );
    } else if (target.record.contentHash === record.contentHash) {
      actions.push({
        action: 'NOOP',
        syncId: record.syncId,
        title: record.title,
      });
    } else if (
      baseRecord &&
      target.record.contentHash !== baseRecord.contentHash
    ) {
      addConflict(
        actions,
        conflicts,
        record.syncId,
        record.title,
        'BOTH_SIDES_CHANGED',
      );
    } else if (!target.managed && !baseRecord) {
      addConflict(
        actions,
        conflicts,
        record.syncId,
        record.title,
        'NOTION_PAGE_NOT_OWNED',
      );
    } else
      actions.push({
        action: 'UPDATE',
        syncId: record.syncId,
        title: record.title,
      });
  }
  return { actions, conflicts };
}

export function buildNotionPullPlan(
  cloudRecords: WorkspaceStorageRecord[],
  remote: NotionRemoteRecord[],
  base: Map<string, NotionManifestRecord>,
): NotionSyncPlan {
  const actions: NotionSyncAction[] = [];
  const conflicts: NotionSyncPlan['conflicts'] = [];
  const duplicateIds = duplicateSyncIds(remote);
  for (const syncId of duplicateIds) {
    const duplicate = remote.find((entry) => entry.record.syncId === syncId)!;
    addConflict(
      actions,
      conflicts,
      syncId,
      duplicate.record.title,
      'NOTION_DUPLICATE_SYNC_ID',
    );
  }
  const cloudById = new Map(
    cloudRecords
      .filter((record) => !record.deleted)
      .map((record) => [record.syncId, record]),
  );
  const remoteById = new Map(
    remote.map((entry) => [entry.record.syncId, entry]),
  );
  for (const entry of remote) {
    if (duplicateIds.has(entry.record.syncId)) continue;
    const incoming = entry.record;
    if (!entry.safeToSync) {
      addConflict(
        actions,
        conflicts,
        incoming.syncId,
        incoming.title,
        'NOTION_CONTENT_UNSUPPORTED',
      );
      continue;
    }
    const current = cloudById.get(incoming.syncId);
    const baseRecord = base.get(incoming.syncId);
    if (!current) {
      actions.push({
        action: 'CREATE',
        syncId: incoming.syncId,
        title: incoming.title,
      });
    } else if (current.contentHash === incoming.contentHash) {
      actions.push({
        action: 'NOOP',
        syncId: incoming.syncId,
        title: incoming.title,
      });
    } else if (
      baseRecord &&
      current.contentHash !== baseRecord.contentHash &&
      incoming.contentHash !== baseRecord.contentHash
    ) {
      addConflict(
        actions,
        conflicts,
        incoming.syncId,
        incoming.title,
        'BOTH_SIDES_CHANGED',
      );
    } else if (!baseRecord || incoming.contentHash !== baseRecord.contentHash) {
      actions.push({
        action: 'UPDATE',
        syncId: incoming.syncId,
        title: incoming.title,
      });
    } else
      actions.push({
        action: 'NOOP',
        syncId: incoming.syncId,
        title: incoming.title,
      });
  }
  for (const current of cloudById.values()) {
    const baseRecord = base.get(current.syncId);
    if (!baseRecord || remoteById.has(current.syncId)) continue;
    if (current.contentHash !== baseRecord.contentHash) {
      addConflict(
        actions,
        conflicts,
        current.syncId,
        current.title,
        'CLOUD_CHANGED_BEFORE_NOTION_DELETE',
      );
    } else
      actions.push({
        action: 'DELETE',
        syncId: current.syncId,
        title: current.title,
      });
  }
  return { actions, conflicts };
}

function addConflict(
  actions: NotionSyncAction[],
  conflicts: NotionSyncPlan['conflicts'],
  syncId: string,
  title: string,
  reason: string,
) {
  conflicts.push({ syncId, reason });
  actions.push({ action: 'CONFLICT', syncId, title });
}

function duplicateSyncIds(remote: NotionRemoteRecord[]): Set<string> {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const entry of remote) {
    if (seen.has(entry.record.syncId)) duplicates.add(entry.record.syncId);
    seen.add(entry.record.syncId);
  }
  return duplicates;
}
