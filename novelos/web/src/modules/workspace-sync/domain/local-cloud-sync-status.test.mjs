import assert from "node:assert/strict";
import test from "node:test";
import { summarizeLocalCloudSyncStatus } from "./local-cloud-sync-status.mjs";

test("reports an unlinked Local project without scanning differences", () => {
  assert.deepEqual(
    summarizeLocalCloudSyncStatus({ mappings: {}, records: [] }),
    {
      state: "UNLINKED",
      remoteProjectId: null,
      pendingCloudCommitCount: 0,
      unsyncedCount: 0,
      newCount: 0,
      modifiedCount: 0,
      deletedCount: 0,
      syncedCount: 0,
      lastSyncedAt: null,
    },
  );
});

test("reports Local records that are new, modified, or deleted since Cloud sync", () => {
  const status = summarizeLocalCloudSyncStatus({
    remoteProjectId: "cloud-1",
    mappings: {
      unchanged: { syncId: "unchanged", baseHash: "same", localPath: "canon/a.md", lastSyncedAt: "2026-09-01T00:00:00.000Z" },
      modified: { syncId: "modified", baseHash: "old", localPath: "canon/b.md", lastSyncedAt: "2026-09-02T00:00:00.000Z" },
      deleted: { syncId: "deleted", baseHash: "gone", localPath: "canon/c.md", lastSyncedAt: "2026-09-03T00:00:00.000Z" },
    },
    records: [
      { syncId: "unchanged", contentHash: "same" },
      { syncId: "modified", contentHash: "new" },
      { syncId: "new", contentHash: "fresh" },
    ],
  });

  assert.deepEqual(status, {
    state: "UNSYNCED",
    remoteProjectId: "cloud-1",
    pendingCloudCommitCount: 0,
    unsyncedCount: 3,
    newCount: 1,
    modifiedCount: 1,
    deletedCount: 1,
    syncedCount: 1,
    lastSyncedAt: "2026-09-03T00:00:00.000Z",
  });
});

test("prioritizes an unfinished Cloud commit in the visible state", () => {
  const status = summarizeLocalCloudSyncStatus({
    remoteProjectId: "cloud-1",
    pendingCloudCommitCount: 4,
    mappings: {},
    records: [{ syncId: "new", contentHash: "fresh" }],
  });

  assert.equal(status.state, "COMMIT_PENDING");
  assert.equal(status.pendingCloudCommitCount, 4);
  assert.equal(status.unsyncedCount, 1);
});
