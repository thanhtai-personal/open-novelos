import assert from "node:assert/strict";
import test from "node:test";
import { transferAiCredentialToCloud } from "./ai-credential-transfer.mjs";

test("a Cloud write failure keeps the Local key and can be retried", async () => {
  let localKey = "local-secret";
  let attempts = 0;
  const dependencies = {
    apiKey: localKey,
    async saveCloud(key) {
      attempts += 1;
      if (attempts === 1) throw new Error("network unavailable");
      assert.equal(key, "local-secret");
    },
    async clearLocal() { localKey = ""; },
  };

  assert.equal(await transferAiCredentialToCloud(dependencies), "failed");
  assert.equal(localKey, "local-secret");
  assert.equal(await transferAiCredentialToCloud(dependencies), "migrated");
  assert.equal(localKey, "");
});

test("empty keys are ignored and a successful Cloud write is required before Local deletion", async () => {
  let cleared = false;
  assert.equal(await transferAiCredentialToCloud({
    apiKey: " ",
    saveCloud() { throw new Error("must not upload"); },
    clearLocal() { cleared = true; },
  }), "empty");
  assert.equal(cleared, false);

  assert.equal(await transferAiCredentialToCloud({
    apiKey: "secret",
    async saveCloud() {},
    async clearLocal() { cleared = true; },
  }), "migrated");
  assert.equal(cleared, true);
});
