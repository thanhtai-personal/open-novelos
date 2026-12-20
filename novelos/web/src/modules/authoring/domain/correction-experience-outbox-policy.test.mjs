import assert from "node:assert/strict";
import test from "node:test";
import {
  acknowledgeOutboxRecord,
  compactOutboxRecords,
  upsertOutboxRecord,
} from "./correction-experience-outbox-policy.mjs";

test("upserts one request and never reopens an acknowledged item", () => {
  const pending = upsertOutboxRecord([], { requestId: "author:1", status: "PENDING" });
  const completed = upsertOutboxRecord(pending, { requestId: "author:1", status: "CAPTURED" });
  const acknowledged = acknowledgeOutboxRecord(completed, "author:1");
  const replay = upsertOutboxRecord(acknowledged, { requestId: "author:1", status: "CAPTURED" });

  assert.equal(replay.length, 1);
  assert.equal(replay[0].status, "CAPTURED");
  assert.equal(replay[0].syncedAt != null, true);
});

test("normalizes duplicate request ids and preserves the original creation time", () => {
  const records = upsertOutboxRecord([
    { requestId: "author:1", status: "PENDING", createdAt: "2026-01-01T00:00:00.000Z" },
    { requestId: "author:1", status: "INVALID", createdAt: "2026-01-02T00:00:00.000Z" },
  ], {
    requestId: "author:1",
    status: "CAPTURED",
    updatedAt: "2026-01-03T00:00:00.000Z",
  });

  assert.equal(records.length, 1);
  assert.equal(records[0].status, "CAPTURED");
  assert.equal(records[0].createdAt, "2026-01-01T00:00:00.000Z");
});

test("compacts only acknowledged records older than thirty days", () => {
  const now = "2026-03-15T00:00:00.000Z";
  const records = compactOutboxRecords([
    { requestId: "old", status: "CAPTURED", syncedAt: "2026-01-01T00:00:00.000Z" },
    { requestId: "recent", status: "CAPTURED", syncedAt: "2026-03-01T00:00:00.000Z" },
    { requestId: "unsynced", status: "INVALID", syncedAt: null },
  ], now);

  assert.deepEqual(records.map((record) => record.requestId), ["recent", "unsynced"]);
});
