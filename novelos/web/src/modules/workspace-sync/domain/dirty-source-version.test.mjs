import test from "node:test";
import assert from "node:assert/strict";
import {
  createDirtySourceVersion,
  shouldClearDirtySourceAfterAiSync,
  shouldClearDirtySourceAfterAuthorResolution,
  shouldTrackManualDirtySource,
  updateDirtySourceVersionCurrent,
} from "./dirty-source-version.mjs";

test("manual source edits retain the original baseline and current dirty version", () => {
  const value = createDirtySourceVersion({
    sourceRef: "canon/05-dan-y/arc-01.md",
    syncId: "sync-1",
    baselineContent: "original synced outline",
    currentContent: "author-edited outline",
    markedAt: "2026-09-14T00:00:00.000Z",
  });
  assert.equal(value.baselineContent, "original synced outline");
  assert.equal(value.currentContent, "author-edited outline");
  assert.equal(value.status, "DIRTY");
  assert.equal(shouldTrackManualDirtySource(value.sourceRef), true);
});

test("later manual edits replace only the dirty copy and keep the original baseline", () => {
  const original = createDirtySourceVersion({
    sourceRef: "canon/01.md",
    baselineContent: "last AI-synced source",
    currentContent: "first manual edit",
  });
  const next = updateDirtySourceVersionCurrent(original, "second manual edit", "2026-09-14T00:00:00.000Z");
  assert.equal(next.baselineContent, "last AI-synced source");
  assert.equal(next.currentContent, "second manual edit");
});

test("chapter prose is excluded while chapter planning metadata remains dirty-tracked", () => {
  assert.equal(shouldTrackManualDirtySource("manuscript/drafts/Chuong-1.md"), false);
  assert.equal(shouldTrackManualDirtySource("manuscript/raw/Chuong-1.md"), false);
  assert.equal(shouldTrackManualDirtySource("canon/06-danh-sach-chuong/001_list.md"), true);
});

test("a normal Local to Cloud save cannot resolve a dirty source", () => {
  const dirty = createDirtySourceVersion({
    sourceRef: "canon/outline.md",
    baselineContent: "synced outline",
    currentContent: "manual outline edit",
  });
  assert.equal(shouldClearDirtySourceAfterAiSync({
    dirty,
    consumedCurrentContent: "manual outline edit",
    cloudSaveConfirmed: true,
  }), false);
});

test("AI resolution clears only the exact dirty version it consumed after Cloud confirms the write", () => {
  const dirty = createDirtySourceVersion({
    sourceRef: "canon/outline.md",
    baselineContent: "synced outline",
    currentContent: "manual outline edit",
  });
  assert.equal(shouldClearDirtySourceAfterAiSync({
    dirty,
    consumedCurrentContent: "manual outline edit",
    currentSourceContent: "AI reconciled outline",
    syncedCloudContent: "AI reconciled outline",
    cloudSaveConfirmed: false,
  }), false);
  assert.equal(shouldClearDirtySourceAfterAiSync({
    dirty,
    consumedCurrentContent: "newer edit made during AI work",
    currentSourceContent: "AI reconciled outline",
    syncedCloudContent: "AI reconciled outline",
    cloudSaveConfirmed: true,
  }), false);
  assert.equal(shouldClearDirtySourceAfterAiSync({
    dirty,
    consumedCurrentContent: "manual outline edit",
    currentSourceContent: "AI reconciled outline",
    syncedCloudContent: "AI reconciled outline",
    cloudSaveConfirmed: true,
  }), true);
});

test("an author conflict choice clears dirty data only after the complete resolution succeeds", () => {
  assert.equal(shouldClearDirtySourceAfterAuthorResolution("RESOLVED"), true);
  assert.equal(shouldClearDirtySourceAfterAuthorResolution("PARTIALLY_APPLIED"), false);
  assert.equal(shouldClearDirtySourceAfterAuthorResolution("FAILED"), false);
});
