import assert from "node:assert/strict";
import test from "node:test";
import { persistThenCommitCloudMutation } from "./cloud-record-mutation.mjs";

test("reports a Cloud write as persisted when the later knowledge commit fails", async () => {
  const write = { revision: 8 };

  const result = await persistThenCommitCloudMutation(
    async () => write,
    async () => { throw new Error("commit unavailable"); },
  );

  assert.equal(result.persisted, write);
  assert.equal(result.committed, null);
  assert.equal(result.commitError, "commit unavailable");
});

test("does not attempt a knowledge commit when the Cloud write itself fails", async () => {
  let commitCalled = false;

  await assert.rejects(
    () => persistThenCommitCloudMutation(
      async () => { throw new Error("revision conflict"); },
      async () => { commitCalled = true; },
    ),
    /revision conflict/u,
  );

  assert.equal(commitCalled, false);
});

test("returns both persisted and committed results on success", async () => {
  const result = await persistThenCommitCloudMutation(
    async () => ({ revision: 8 }),
    async () => ({ knowledgeVersion: 9 }),
  );

  assert.deepEqual(result, {
    persisted: { revision: 8 },
    committed: { knowledgeVersion: 9 },
    commitError: null,
  });
});
