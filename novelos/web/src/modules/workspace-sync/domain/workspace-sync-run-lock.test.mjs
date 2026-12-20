import assert from "node:assert/strict";
import test from "node:test";
import { withWorkspaceSyncLock } from "./workspace-sync-run-lock.mjs";

test("rejects a second sync for the same Local and Cloud pair", async () => {
  let release;
  const first = withWorkspaceSyncLock("local-1:cloud-1", () => new Promise((resolve) => {
    release = resolve;
  }), null);

  await assert.rejects(
    () => withWorkspaceSyncLock("local-1:cloud-1", async () => "second", null),
    /WORKSPACE_SYNC_ALREADY_RUNNING/,
  );

  release("first");
  assert.equal(await first, "first");
});

test("releases the sync lock after a failed operation", async () => {
  await assert.rejects(
    () => withWorkspaceSyncLock("local-2:cloud-2", async () => {
      throw new Error("failed");
    }, null),
    /failed/,
  );

  assert.equal(
    await withWorkspaceSyncLock("local-2:cloud-2", async () => "retried", null),
    "retried",
  );
});

test("uses an origin-wide browser lock when available", async () => {
  const requested = [];
  const lockManager = {
    async request(name, options, callback) {
      requested.push({ name, options });
      return callback({ name });
    },
  };

  const result = await withWorkspaceSyncLock(
    "local-3:cloud-3",
    async () => "locked",
    lockManager,
  );

  assert.equal(result, "locked");
  assert.deepEqual(requested, [{
    name: "novelos-workspace-sync:local-3:cloud-3",
    options: { ifAvailable: true, mode: "exclusive" },
  }]);
});
