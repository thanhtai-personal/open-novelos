import assert from "node:assert/strict";
import test from "node:test";
import { findLocalMappingForCloudTarget } from "./local-review-source-policy.mjs";

test("matches a Cloud review target to its linked Local source path", () => {
  const mapping = { syncId: "sync-1", cloudId: "cloud-doc-1", localPath: "canon/current.md" };
  assert.equal(findLocalMappingForCloudTarget({ "sync-1": mapping }, "cloud-doc-1"), mapping);
});

test("falls back to sync id for older mappings without Cloud ids", () => {
  const mapping = { syncId: "sync-1", localPath: "canon/current.md" };
  assert.equal(findLocalMappingForCloudTarget({ "sync-1": mapping }, "sync-1"), mapping);
});

test("does not guess a Local source when the Cloud target is unmapped", () => {
  assert.equal(findLocalMappingForCloudTarget({ "sync-1": { syncId: "sync-1", cloudId: "cloud-1" } }, "cloud-2"), null);
  assert.equal(findLocalMappingForCloudTarget({}, ""), null);
});
