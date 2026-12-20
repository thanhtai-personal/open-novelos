export const CLOUD_SNAPSHOT_STALE_TIME_MS = 60_000;

export function cloudSnapshotQueryKey(userId, projectId) {
  return ["workspace-sync", "cloud-snapshot", userId, projectId];
}
