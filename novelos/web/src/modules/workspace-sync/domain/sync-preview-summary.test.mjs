import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSyncPlan,
  noopMappingIsCurrent,
  summarizeSyncPlan,
} from "./sync-planner.mjs";

test("reports a completed preview with no changes instead of leaving the result ambiguous", () => {
  const summary = summarizeSyncPlan({
    items: [{ action: "NOOP" }, { action: "NOOP" }],
    counts: { CREATE_CLOUD: 0, UPDATE_CLOUD: 0, CREATE_LOCAL: 0, UPDATE_LOCAL: 0, CONFLICT: 0, NOOP: 2, SKIP: 0 },
  });

  assert.deepEqual(summary, {
    state: "NO_CHANGES",
    actionable: 0,
    cloudWrites: 0,
    localWrites: 0,
    conflicts: 0,
    unchanged: 2,
    skipped: 0,
    total: 2,
  });
});

test("reports actionable records and conflicts after preview", () => {
  const summary = summarizeSyncPlan({
    items: new Array(6).fill(null),
    counts: { CREATE_CLOUD: 2, UPDATE_CLOUD: 1, CREATE_LOCAL: 1, UPDATE_LOCAL: 0, CONFLICT: 1, NOOP: 1, SKIP: 0 },
  });

  assert.deepEqual(summary, {
    state: "READY",
    actionable: 4,
    cloudWrites: 3,
    localWrites: 1,
    conflicts: 1,
    unchanged: 1,
    skipped: 0,
    total: 6,
  });
});

test("makes a conflict-only preview explicit", () => {
  const summary = summarizeSyncPlan({
    items: [{ action: "CONFLICT" }],
    counts: { CREATE_CLOUD: 0, UPDATE_CLOUD: 0, CREATE_LOCAL: 0, UPDATE_LOCAL: 0, CONFLICT: 1, NOOP: 0, SKIP: 0 },
  });

  assert.equal(summary.state, "CONFLICTS_ONLY");
  assert.equal(summary.conflicts, 1);
});

test("recognizes an unchanged record whose sync mapping is already current", () => {
  const item = {
    action: "NOOP",
    syncId: "sync-1",
    local: { syncId: "sync-1", recordType: "DOCUMENT", localPath: "canon/a.md", sourceRef: "canon/a.md", contentHash: "same" },
    cloud: { syncId: "sync-1", recordType: "DOCUMENT", cloudId: "cloud-record", revision: 7, contentHash: "same" },
    mapping: { syncId: "sync-1", recordType: "DOCUMENT", localPath: "canon/a.md", cloudId: "cloud-record", cloudRevision: 7, baseHash: "same" },
  };

  assert.equal(noopMappingIsCurrent(item), true);
  assert.equal(noopMappingIsCurrent({
    ...item,
    cloud: { ...item.cloud, revision: 8 },
  }), false);
});

test("does not mirror a Cloud Raw as approved prose or delete it, while author Local saves remain possible", () => {
  const cloud = {
    syncId: "chapter-4", recordType: "DOCUMENT", subtype: "CHAPTER",
    versionKind: "RAW", contentHash: "ai-raw", deleted: false,
  };
  const local = {
    syncId: "chapter-4", recordType: "DOCUMENT", subtype: "CHAPTER",
    contentHash: "author-draft",
  };
  for (const direction of ["LOCAL_TO_CLOUD", "CLOUD_TO_LOCAL", "BIDIRECTIONAL"]) {
    for (const localRecords of [[], [local]]) {
      const plan = buildSyncPlan({
        direction, localRecords, cloudRecords: [cloud], mappings: {}, force: true,
      });
      const expected = direction === "LOCAL_TO_CLOUD" && localRecords.length
        ? "UPDATE_CLOUD" : "SKIP";
      assert.equal(plan.items[0].action, expected, `${direction} with ${localRecords.length} Local records`);
    }
  }
});

test("an approved Cloud chapter remains eligible for sync", () => {
  const plan = buildSyncPlan({
    direction: "CLOUD_TO_LOCAL", localRecords: [],
    cloudRecords: [{
      syncId: "chapter-4", recordType: "DOCUMENT", subtype: "CHAPTER",
      versionKind: "APPROVED", contentHash: "approved", deleted: false,
    }],
    mappings: {},
  });
  assert.equal(plan.items[0].action, "CREATE_LOCAL");
});

test("Local to Cloud uses Local for unrelated copies after the user chose that direction", () => {
  const plan = buildSyncPlan({
    direction: "LOCAL_TO_CLOUD",
    localRecords: [{ syncId: "sync-1", contentHash: "local" }],
    cloudRecords: [{ syncId: "sync-1", contentHash: "cloud", deleted: false }],
    mappings: {},
  });

  assert.equal(plan.items[0].action, "UPDATE_CLOUD");
});

test("Local to Cloud deletes an unchanged mapped Cloud record after its Local file was deleted", () => {
  const plan = buildSyncPlan({
    direction: "LOCAL_TO_CLOUD",
    localRecords: [],
    cloudRecords: [{
      syncId: "sync-1",
      cloudId: "cloud-record",
      revision: 7,
      contentHash: "last-synced",
      deleted: false,
    }],
    mappings: {
      "sync-1": {
        syncId: "sync-1",
        recordType: "DOCUMENT",
        localPath: "canon/a.md",
        cloudId: "cloud-record",
        cloudRevision: 7,
        baseHash: "last-synced",
      },
    },
  });

  assert.equal(plan.items[0].action, "DELETE_CLOUD");
  assert.deepEqual(summarizeSyncPlan(plan), {
    state: "READY",
    actionable: 1,
    cloudWrites: 1,
    localWrites: 0,
    conflicts: 0,
    unchanged: 0,
    skipped: 0,
    total: 1,
  });
});

test("Local to Cloud does not delete a mapped Cloud record changed after the last sync", () => {
  const plan = buildSyncPlan({
    direction: "LOCAL_TO_CLOUD",
    localRecords: [],
    cloudRecords: [{
      syncId: "sync-1",
      cloudId: "cloud-record",
      revision: 8,
      contentHash: "changed-on-cloud",
      deleted: false,
    }],
    mappings: {
      "sync-1": {
        syncId: "sync-1",
        recordType: "DOCUMENT",
        localPath: "canon/a.md",
        cloudId: "cloud-record",
        cloudRevision: 7,
        baseHash: "last-synced",
      },
    },
  });

  assert.equal(plan.items[0].action, "CONFLICT");
  assert.equal(plan.items[0].reason, "LOCAL_DELETED");
});

test("regular Local to Cloud keeps an unlinked Cloud-only record", () => {
  const plan = buildSyncPlan({
    direction: "LOCAL_TO_CLOUD",
    localRecords: [],
    cloudRecords: [{
      syncId: "cloud-only",
      cloudId: "cloud-record",
      revision: 1,
      contentHash: "cloud",
      deleted: false,
    }],
    mappings: {},
  });

  assert.equal(plan.items[0].action, "SKIP");
});

test("forced Local to Cloud deletes an unlinked Cloud-only record", () => {
  const plan = buildSyncPlan({
    direction: "LOCAL_TO_CLOUD",
    localRecords: [],
    cloudRecords: [{
      syncId: "cloud-only",
      cloudId: "cloud-record",
      revision: 1,
      contentHash: "cloud",
      deleted: false,
    }],
    mappings: {},
    force: true,
  });

  assert.equal(plan.force, true);
  assert.equal(plan.items[0].action, "DELETE_CLOUD");
});

test("forced Local to Cloud deletes a mapped Cloud record even when Cloud changed", () => {
  const plan = buildSyncPlan({
    direction: "LOCAL_TO_CLOUD",
    localRecords: [],
    cloudRecords: [{
      syncId: "sync-1",
      cloudId: "cloud-record",
      revision: 8,
      contentHash: "changed-on-cloud",
      deleted: false,
    }],
    mappings: {
      "sync-1": {
        syncId: "sync-1",
        recordType: "DOCUMENT",
        localPath: "canon/a.md",
        cloudId: "cloud-record",
        cloudRevision: 7,
        baseHash: "last-synced",
      },
    },
    force: true,
  });

  assert.equal(plan.items[0].action, "DELETE_CLOUD");
});

test("forced Local to Cloud overwrites a changed Cloud target", () => {
  const plan = buildSyncPlan({
    direction: "LOCAL_TO_CLOUD",
    localRecords: [{ syncId: "sync-1", contentHash: "local-change" }],
    cloudRecords: [{
      syncId: "sync-1",
      cloudId: "cloud-record",
      revision: 8,
      contentHash: "cloud-change",
      deleted: false,
    }],
    mappings: {
      "sync-1": {
        syncId: "sync-1",
        baseHash: "last-synced",
        cloudId: "cloud-record",
      },
    },
    force: true,
  });

  assert.equal(plan.items[0].action, "UPDATE_CLOUD");
});

test("forced Cloud to Local deletes an unlinked Local-only record", () => {
  const plan = buildSyncPlan({
    direction: "CLOUD_TO_LOCAL",
    localRecords: [{
      syncId: "local-only",
      localPath: "canon/local-only.md",
      sourceRef: "canon/local-only.md",
      contentHash: "local",
    }],
    cloudRecords: [],
    mappings: {},
    force: true,
  });

  assert.equal(plan.force, true);
  assert.equal(plan.items[0].action, "DELETE_LOCAL");
});

test("forced Cloud to Local overwrites a changed Local target", () => {
  const plan = buildSyncPlan({
    direction: "CLOUD_TO_LOCAL",
    localRecords: [{ syncId: "sync-1", contentHash: "local-change" }],
    cloudRecords: [{
      syncId: "sync-1",
      cloudId: "cloud-record",
      revision: 8,
      contentHash: "cloud-change",
      deleted: false,
    }],
    mappings: {
      "sync-1": {
        syncId: "sync-1",
        baseHash: "last-synced",
        cloudId: "cloud-record",
      },
    },
    force: true,
  });

  assert.equal(plan.items[0].action, "UPDATE_LOCAL");
});

test("force is ignored for bidirectional sync because it has no single source", () => {
  const plan = buildSyncPlan({
    direction: "BIDIRECTIONAL",
    localRecords: [{ syncId: "sync-1", contentHash: "local" }],
    cloudRecords: [{ syncId: "sync-1", contentHash: "cloud", deleted: false }],
    mappings: {},
    force: true,
  });

  assert.equal(plan.force, false);
  assert.equal(plan.items[0].action, "CONFLICT");
});

test("two-way sync still requires a decision for unrelated copies", () => {
  const plan = buildSyncPlan({
    direction: "BIDIRECTIONAL",
    localRecords: [{ syncId: "sync-1", contentHash: "local" }],
    cloudRecords: [{ syncId: "sync-1", contentHash: "cloud", deleted: false }],
    mappings: {},
  });

  assert.equal(plan.items[0].action, "CONFLICT");
  assert.equal(plan.items[0].reason, "UNRELATED_COPIES");
});
