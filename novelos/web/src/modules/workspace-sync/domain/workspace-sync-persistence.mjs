export function persistedSyncOutcome(result, syncedAt = new Date().toISOString()) {
  return {
    lastSyncAt: syncedAt,
    lastSyncState: syncState(result),
    lastSyncCompleted: normalizeCount(result.completed),
    lastSyncConflictCount: normalizeRows(result.conflicts),
    lastSyncPartialCount: Math.max(
      normalizeRows(result.partial),
      normalizeRows(result.failures),
    ),
  };
}

function syncState(result) {
  if (normalizeCount(result.pendingCloudCommitCount) > 0) return "COMMIT_PENDING";
  if (normalizeRows(result.conflicts) > 0) return "CONFLICT";
  if (
    normalizeRows(result.partial) > 0 ||
    normalizeRows(result.failures) > 0 ||
    result.storyGraphError
  ) return "PARTIAL";
  return "SYNCED";
}

function normalizeRows(value) {
  return Array.isArray(value) ? value.length : 0;
}

function normalizeCount(value) {
  const count = Number(value);
  return Number.isInteger(count) && count > 0 ? count : 0;
}
