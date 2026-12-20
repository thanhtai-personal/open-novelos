import assert from "node:assert/strict";
import test from "node:test";
import { persistedSyncOutcome } from "./workspace-sync-persistence.mjs";

const base = {
  completed: 12,
  conflicts: [],
  partial: [],
  pendingCloudCommitCount: 0,
  failures: [],
};

test("persists a completed sync result for the remembered folder", () => {
  assert.deepEqual(
    persistedSyncOutcome(base, "2026-09-09T12:00:00.000Z"),
    {
      lastSyncAt: "2026-09-09T12:00:00.000Z",
      lastSyncState: "SYNCED",
      lastSyncCompleted: 12,
      lastSyncConflictCount: 0,
      lastSyncPartialCount: 0,
    },
  );
});

test("keeps pending commit, conflict, and partial outcomes distinguishable", () => {
  assert.equal(
    persistedSyncOutcome({ ...base, pendingCloudCommitCount: 1 }).lastSyncState,
    "COMMIT_PENDING",
  );
  assert.equal(
    persistedSyncOutcome({ ...base, conflicts: [{}] }).lastSyncState,
    "CONFLICT",
  );
  assert.equal(
    persistedSyncOutcome({ ...base, partial: [{}] }).lastSyncState,
    "PARTIAL",
  );
});
