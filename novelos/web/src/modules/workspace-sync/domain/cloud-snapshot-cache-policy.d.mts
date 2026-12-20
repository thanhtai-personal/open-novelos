export const CLOUD_SNAPSHOT_STALE_TIME_MS: number;
export function cloudSnapshotQueryKey(
  userId: string,
  projectId: string,
): readonly ["workspace-sync", "cloud-snapshot", string, string];
