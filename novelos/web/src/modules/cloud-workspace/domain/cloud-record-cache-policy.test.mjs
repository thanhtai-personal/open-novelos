import test from "node:test";
import assert from "node:assert/strict";
import { cloudMutationCacheScope } from "./cloud-record-cache-policy.mjs";

const chapter = { syncId: "chap-1", recordType: "DOCUMENT", subtype: "CHAPTER" };

test("save invalidates only the owner family, not counts or other families", () => {
  assert.deepEqual(cloudMutationCacheScope(chapter, "save"), {
    family: "DOCUMENT", syncId: "chap-1", invalidateCounts: false,
    invalidateTimeline: true, invalidateGraph: true,
  });
});

test("create and delete invalidate cached record counts", () => {
  for (const action of ["create", "delete"]) {
    assert.equal(cloudMutationCacheScope(chapter, action).invalidateCounts, true);
  }
});

test("ideas do not refetch chapter timelines", () => {
  assert.deepEqual(
    cloudMutationCacheScope({ syncId: "idea-1", recordType: "IDEA", subtype: "IDEA" }, "save"),
    { family: "IDEA", syncId: "idea-1", invalidateCounts: false,
      invalidateTimeline: false, invalidateGraph: true },
  );
});

test("invalid cache mutation input is rejected", () => {
  assert.throws(() => cloudMutationCacheScope(null, "save"), /CLOUD_MUTATION_RECORD_REQUIRED/u);
  assert.throws(() => cloudMutationCacheScope(chapter, "sync"), /CLOUD_MUTATION_ACTION_INVALID/u);
});
