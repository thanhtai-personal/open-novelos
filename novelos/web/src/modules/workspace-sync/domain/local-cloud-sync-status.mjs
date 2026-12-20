export function summarizeLocalCloudSyncStatus({
  remoteProjectId,
  pendingCloudCommitCount = 0,
  mappings,
  records,
}) {
  if (!remoteProjectId) return emptyStatus();

  const recordsBySyncId = new Map(records.map((record) => [record.syncId, record]));
  let newCount = 0;
  let modifiedCount = 0;
  let deletedCount = 0;
  let syncedCount = 0;

  for (const record of records) {
    const mapping = mappings[record.syncId];
    if (!mapping) {
      newCount += 1;
    } else if (!mapping.baseHash || mapping.baseHash !== record.contentHash) {
      modifiedCount += 1;
    } else {
      syncedCount += 1;
    }
  }

  for (const mapping of Object.values(mappings)) {
    if (!recordsBySyncId.has(mapping.syncId)) deletedCount += 1;
  }

  const unsyncedCount = newCount + modifiedCount + deletedCount;
  const pending = normalizeCount(pendingCloudCommitCount);
  const lastSyncedAt = Object.values(mappings)
    .map((mapping) => mapping.lastSyncedAt)
    .filter(Boolean)
    .sort()
    .at(-1) ?? null;

  return {
    state: pending > 0 ? "COMMIT_PENDING" : unsyncedCount > 0 ? "UNSYNCED" : "SYNCED",
    remoteProjectId,
    pendingCloudCommitCount: pending,
    unsyncedCount,
    newCount,
    modifiedCount,
    deletedCount,
    syncedCount,
    lastSyncedAt,
  };
}

function emptyStatus() {
  return {
    state: "UNLINKED",
    remoteProjectId: null,
    pendingCloudCommitCount: 0,
    unsyncedCount: 0,
    newCount: 0,
    modifiedCount: 0,
    deletedCount: 0,
    syncedCount: 0,
    lastSyncedAt: null,
  };
}

function normalizeCount(value) {
  const count = Number(value);
  return Number.isInteger(count) && count > 0 ? count : 0;
}
