import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCloudWorkspaceView,
  selectCloudWorkspaceRecord,
} from "./cloud-workspace-view.mjs";

const snapshot = {
  project: {
    id: "cloud-1",
    name: "Demo Story",
    slug: "demo-story",
    status: "ACTIVE",
    knowledgeVersion: 12,
    revision: 8,
  },
  records: [
    {
      syncId: "chapter-1",
      recordType: "DOCUMENT",
      subtype: "CHAPTER",
      title: "Chương 1",
      sourceRef: "manuscript/drafts/00001.md",
      status: "DRAFT",
      contentMd: "# Chương 1",
      deleted: false,
    },
    {
      syncId: "character-1",
      recordType: "ENTITY",
      subtype: "CHARACTER",
      title: "Lạc Tam Sơn",
      sourceRef: "characters/001_Lac_Tam_Son.md",
      status: "CURRENT",
      contentMd: "# Lạc Tam Sơn",
    },
    {
      syncId: "deleted-1",
      recordType: "DOCUMENT",
      subtype: "CANON",
      title: "Bản cũ",
      sourceRef: "canon/deleted.md",
      status: "DELETED",
      contentMd: "# Bản cũ",
      deleted: true,
    },
  ],
};

test("cloud snapshot builds a readable project view without Local state", () => {
  const view = buildCloudWorkspaceView(snapshot);

  assert.equal(view.project.id, "cloud-1");
  assert.equal(view.totalRecords, 2);
  assert.deepEqual(view.groups, [
    { recordType: "DOCUMENT", count: 1 },
    { recordType: "ENTITY", count: 1 },
  ]);
  assert.deepEqual(
    view.records.map((record) => record.syncId),
    ["character-1", "chapter-1"],
  );
});

test("cloud record selection returns Markdown directly from the snapshot", () => {
  const view = buildCloudWorkspaceView(snapshot);

  assert.equal(
    selectCloudWorkspaceRecord(view.records, "chapter-1")?.contentMd,
    "# Chương 1",
  );
  assert.equal(selectCloudWorkspaceRecord(view.records, "deleted-1"), null);
});

test("Raw branch remains separate from sync records but is available to the Raw tab", () => {
  const view = buildCloudWorkspaceView({ ...snapshot, chapterRawRecords: [{
    syncId: "chapter-1", recordType: "DOCUMENT", subtype: "CHAPTER",
    title: "Chương 1", sourceRef: "manuscript/drafts/00001.md",
    status: "RAW", versionKind: "RAW", contentMd: "Raw prose", deleted: false,
  }] });
  assert.equal(view.records.length, 2);
  assert.equal(view.chapterRawRecords.length, 1);
  assert.equal(view.chapterRawRecords[0].contentMd, "Raw prose");
});

test("Approved branch remains available for publishing beside author Working", () => {
  const view = buildCloudWorkspaceView({ ...snapshot, chapterApprovedRecords: [{
    syncId: "chapter-1", recordType: "DOCUMENT", subtype: "CHAPTER",
    title: "Chương 1", sourceRef: "manuscript/drafts/00001.md",
    status: "APPROVED", versionKind: "APPROVED", versionId: "approved-1",
    contentMd: "Approved prose", deleted: false,
  }] });
  assert.equal(view.records[1].contentMd, "# Chương 1");
  assert.equal(view.chapterApprovedRecords.length, 1);
  assert.equal(view.chapterApprovedRecords[0].versionId, "approved-1");
});
