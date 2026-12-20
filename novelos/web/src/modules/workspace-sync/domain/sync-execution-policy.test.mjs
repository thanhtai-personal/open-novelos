import assert from "node:assert/strict";
import test from "node:test";
import { selectLocalSaveExecutionItems, selectSyncExecutionItems, selectSyncMetadataRepairItems, syncExecutionProgress } from "./sync-execution-policy.mjs";

const currentNoop = {
  syncId: "unchanged",
  action: "NOOP",
  local: {
    recordType: "DOCUMENT",
    localPath: "canon/a.md",
    sourceRef: "canon/a.md",
    contentHash: "same",
  },
  cloud: {
    cloudId: "cloud-unchanged",
    revision: 4,
    contentHash: "same",
  },
  mapping: {
    syncId: "unchanged",
    recordType: "DOCUMENT",
    localPath: "canon/a.md",
    cloudId: "cloud-unchanged",
    cloudRevision: 4,
    baseHash: "same",
  },
};

test("sync execution excludes unchanged, skipped, and conflicting records", () => {
  const plan = [
    currentNoop,
    { syncId: "skip", action: "SKIP" },
    { syncId: "conflict", action: "CONFLICT" },
    { syncId: "changed", action: "UPDATE_CLOUD" },
  ];

  assert.deepEqual(
    selectSyncExecutionItems(plan).map((item) => item.syncId),
    ["changed"],
  );
});

test("sync execution leaves unchanged records out of content work but selects stale mappings for repair", () => {
  const plan = [
    { ...currentNoop, syncId: "unmapped", mapping: undefined },
  ];

  assert.deepEqual(
    selectSyncExecutionItems(plan).map((item) => item.syncId),
    [],
  );
  assert.deepEqual(
    selectSyncMetadataRepairItems(plan).map((item) => item.syncId),
    ["unmapped"],
  );
});

test("force sync progress contains only changed records, not unchanged mapping repairs", () => {
  const plan = [
    ...Array.from({ length: 102 }, (_, index) => ({
      ...currentNoop,
      syncId: `unchanged-${index}`,
      mapping: undefined,
    })),
    { syncId: "changed", action: "UPDATE_CLOUD", local: { sourceRef: "canon/changed.md" } },
  ];

  assert.deepEqual(
    selectSyncExecutionItems(plan).map((item) => item.syncId),
    ["changed"],
  );
  assert.equal(syncExecutionProgress(selectSyncExecutionItems(plan), 0).total, 1);
  assert.equal(selectSyncMetadataRepairItems(plan).length, 102);
});

test("local save sync uploads only the just-saved path and handles an explicit deletion", () => {
  const plan = [
    { syncId: "target", action: "UPDATE_CLOUD", local: { sourceRef: "manuscript/drafts/chapter-1.md" } },
    { syncId: "other", action: "UPDATE_CLOUD", local: { sourceRef: "canon/other.md" } },
    { syncId: "create", action: "CREATE_CLOUD", local: { sourceRef: "canon/new.md" } },
    { syncId: "delete", action: "DELETE_CLOUD", cloud: { sourceRef: "ideas/items/deleted.md" }, mapping: { localPath: "ideas/items/deleted.md" } },
    { syncId: "conflict", action: "CONFLICT", local: { sourceRef: "manuscript/drafts/conflict.md" } },
  ];

  assert.deepEqual(
    selectLocalSaveExecutionItems(plan, ["manuscript\\drafts\\chapter-1.md"]).map((item) => item.syncId),
    ["target"],
  );
  assert.deepEqual(
    selectLocalSaveExecutionItems(plan, ["ideas/items/deleted.md"]).map((item) => item.syncId),
    ["delete"],
  );
});

test("progress counts only records actually processed after a mostly unchanged preview", () => {
  const plan = [
    ...Array.from({ length: 1044 }, (_, index) => ({
      ...currentNoop,
      syncId: `unchanged-${index}`,
      mapping: { ...currentNoop.mapping, syncId: `unchanged-${index}` },
    })),
    { syncId: "changed", action: "UPDATE_CLOUD", local: { sourceRef: "canon/changed.md" } },
  ];
  const items = selectSyncExecutionItems(plan);

  assert.deepEqual(syncExecutionProgress(items, 0), {
    processed: 0, total: 1, action: null, sourceRef: "",
  });
  assert.deepEqual(syncExecutionProgress(items, 1), {
    processed: 1, total: 1, action: "UPDATE_CLOUD", sourceRef: "canon/changed.md",
  });
});
