import assert from "node:assert/strict";
import test from "node:test";
import { reviewCloudProjectId } from "./review-project-id.mjs";

test("uses the linked Cloud project ID to load GPT proposals from their source", () => {
  assert.equal(reviewCloudProjectId(" cloud-project-1 "), "cloud-project-1");
});

test("does not send a Local-only project ID to the Cloud review API", () => {
  assert.equal(reviewCloudProjectId(null), null);
  assert.equal(reviewCloudProjectId("  "), null);
});
