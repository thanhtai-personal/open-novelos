import assert from "node:assert/strict";
import test from "node:test";
const {
  CLOUD_SNAPSHOT_STALE_TIME_MS,
  cloudSnapshotQueryKey,
} = await import(new URL("./cloud-snapshot-cache-policy.mjs", import.meta.url));

test("Cloud Studio and Source & Sync can share one user-scoped snapshot cache", () => {
  assert.deepEqual(cloudSnapshotQueryKey("user-1", "project-1"), [
    "workspace-sync",
    "cloud-snapshot",
    "user-1",
    "project-1",
  ]);
});

test("a remount does not immediately refetch an unchanged full snapshot", () => {
  assert.ok(CLOUD_SNAPSHOT_STALE_TIME_MS >= 60_000);
});
