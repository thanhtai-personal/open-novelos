import test from "node:test";
import assert from "node:assert/strict";
import { shouldSyncStoryGraph } from "./story-graph-sync-policy.mjs";

test("an explicitly saved story graph syncs despite unrelated record conflicts", () => {
  assert.equal(shouldSyncStoryGraph({
    direction: "LOCAL_TO_CLOUD",
    localSaveSourceRefs: [".novelos/state/graph/story-graph.json"],
    includeStoryGraph: true,
    hasConflicts: true,
  }), true);
});

test("ordinary local saves do not trigger an implicit graph upload", () => {
  assert.equal(shouldSyncStoryGraph({
    direction: "LOCAL_TO_CLOUD",
    localSaveSourceRefs: ["canon/example.md"],
  }), false);
});

test("full sync uploads the graph only when its record sync has no conflicts or partial writes", () => {
  assert.equal(shouldSyncStoryGraph({ direction: "LOCAL_TO_CLOUD" }), true);
  assert.equal(shouldSyncStoryGraph({ direction: "LOCAL_TO_CLOUD", hasConflicts: true }), false);
  assert.equal(shouldSyncStoryGraph({ direction: "LOCAL_TO_CLOUD", hasPartial: true }), false);
});
