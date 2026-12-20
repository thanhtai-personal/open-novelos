import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCloudRecordEdit,
  buildAuthorChapterWorkingEdit,
  buildLocalRecordEdit,
  editableCloudRecordContent,
  isCloudRecordEditDirty,
  shouldPersistCloudRecordEdit,
} from "./cloud-record-edit.mjs";

test("PUBLIC and APPROVED chapter snapshots cannot be saved through workspace sync", () => {
  const chapter = { subtype: "CHAPTER", contentMd: "Reader body", versionKind: "PUBLIC" };
  assert.equal(shouldPersistCloudRecordEdit(chapter, "Modified text"), false);
  assert.equal(shouldPersistCloudRecordEdit({ ...chapter, versionKind: "APPROVED" }, "Modified text"), false);
  assert.equal(shouldPersistCloudRecordEdit({ ...chapter, versionKind: "EDIT" }, "Modified text"), true);
});

test("an explicit author Working copy can be saved from unchanged Raw without enabling ordinary no-op saves", () => {
  const raw = { subtype: "CHAPTER", versionKind: "RAW", contentMd: "# Chapter\n\nRaw text" };
  assert.equal(shouldPersistCloudRecordEdit(raw, raw.contentMd, {}), false);
  assert.equal(shouldPersistCloudRecordEdit(raw, raw.contentMd, { startAuthorWorking: true }), true);
  assert.equal(shouldPersistCloudRecordEdit({ ...raw, versionKind: "WORKING" }, raw.contentMd, { startAuthorWorking: true }), false);
});

test("author Working copy keeps Raw prose and lineage but uses the Draft source path", async () => {
  const raw = {
    syncId: "45710e6e-79a5-513f-914d-8a260d758423",
    cloudId: "chapter-id",
    recordType: "DOCUMENT",
    subtype: "CHAPTER",
    sourceRef: "manuscript/raw/chapter-001.md",
    status: "RAW",
    versionKind: "RAW",
    contentMd: "# Chapter 1\n\nUnchanged raw prose.",
    contentJson: {
      source: { ref: "manuscript/raw/chapter-001.md" },
      outlineLineage: { level1: ["arc-1"] },
      aiWorldDelta: { summary: "A change" },
    },
    revision: 3,
    versionId: "raw-version",
  };
  const working = await buildAuthorChapterWorkingEdit(raw);
  assert.equal(working.sourceRef, "manuscript/drafts/chapter-001.md");
  assert.equal(working.status, "DRAFT");
  assert.equal(working.contentMd, raw.contentMd);
  assert.deepEqual(working.contentJson.outlineLineage, raw.contentJson.outlineLineage);
  assert.deepEqual(working.contentJson.aiWorldDelta, raw.contentJson.aiWorldDelta);
  assert.equal(working.contentJson.source.ref, working.sourceRef);
  assert.equal(raw.sourceRef, "manuscript/raw/chapter-001.md");
});

test("dirty state covers every record editor instance and ignores clean/empty drafts", () => {
  const record = { contentMd: "Current text" };

  assert.equal(isCloudRecordEditDirty(record, "Changed text"), true);
  assert.equal(isCloudRecordEditDirty(record, "Current text"), false);
  assert.equal(isCloudRecordEditDirty(null, "Changed text"), false);
});

test("editor removes sync identity from editable Markdown and preserves the external id", async () => {
  const syncId = "45710e6e-79a5-513f-914d-8a260d758423";
  const current = {
    syncId,
    recordType: "DOCUMENT",
    subtype: "CHAPTER",
    title: "Chương 12",
    sourceRef: "manuscript/drafts/Chuong-12.md",
    status: "DRAFT",
    contentMd: `---\nnovelos:\n  syncId: "${syncId}"\n---\n\n# Chương 12\n\nNội dung.`,
    contentJson: null,
    contentHash: "old-hash",
  };

  const editable = editableCloudRecordContent(current);
  assert.equal(editable.includes("syncId"), false);
  assert.match(editable, /^# Chương 12/m);

  const edited = await buildLocalRecordEdit(current, `${editable}\n\nĐoạn mới.`);
  assert.equal(edited.syncId, syncId);
  assert.equal(edited.syncId, syncId);
  assert.equal(edited.contentMd.includes("syncId"), false);
});

test("cloud Markdown edit preserves identity and revision while rebuilding derived data", async () => {
  const current = {
    syncId: "45710e6e-79a5-513f-914d-8a260d758423",
    cloudId: "cloud-record-1",
    recordType: "DOCUMENT",
    subtype: "CANON",
    title: "Tên cũ",
    sourceRef: "canon/001_Ten_Cu.md",
    status: "APPROVED",
    contentMd: "# Tên cũ\n\nNội dung cũ.",
    contentJson: { stale: true },
    contentHash: "old-hash",
    revision: 7,
    versionId: "version-7",
    versionNumber: 7,
  };

  const edited = await buildCloudRecordEdit(
    current,
    "# Tên mới\n\n**Trạng thái:** CURRENT\n\nNội dung mới.",
  );

  assert.equal(edited.syncId, current.syncId);
  assert.equal(edited.cloudId, current.cloudId);
  assert.equal(edited.revision, 7);
  assert.equal(edited.title, "Tên mới");
  assert.equal(edited.contentMd.includes("Nội dung mới"), true);
  assert.equal(edited.contentJson?.source?.ref, "canon/001_Ten_Cu.md");
  assert.notEqual(edited.contentHash, "old-hash");
});

test("Cloud outline edit preserves structured units and applies edited units", async () => {
  const current = {
    syncId: "45710e6e-79a5-513f-914d-8a260d758423",
    cloudId: "outline-id",
    recordType: "DOCUMENT",
    subtype: "ARC_OUTLINE",
    title: "Current outline",
    sourceRef: "outlines/current.md",
    status: "ACTIVE",
    contentMd: "# Current outline\n\nOld prose.",
    contentJson: {
      owner: { sourcePath: "outlines/current.md" },
      outlineUnits: [{ stableId: "arc-1", type: "ARC", title: "Old arc", order: 1 }],
    },
    contentHash: "old-hash",
    revision: 4,
  };
  const units = [{ stableId: "arc-1", type: "ARC", title: "Revised arc", order: 1 }];

  const edited = await buildCloudRecordEdit(
    current,
    "# Current outline\n\nNew prose.",
    { outlineUnits: units },
  );

  assert.deepEqual(edited.contentJson.outlineUnits, units);
  assert.deepEqual(edited.contentJson.owner, current.contentJson.owner);
  assert.match(edited.contentMd, /New prose/u);
});

test("cloud edit rejects Markdown that changes the record kind", async () => {
  const current = {
    syncId: "45710e6e-79a5-513f-914d-8a260d758423",
    recordType: "DOCUMENT",
    subtype: "CANON",
    title: "Canon",
    sourceRef: "characters/001_Nhan_Vat.md",
    status: "APPROVED",
    contentMd: "# Canon",
    contentJson: null,
    contentHash: "old-hash",
    revision: 1,
  };

  await assert.rejects(
    () => buildCloudRecordEdit(current, "# Nhân vật"),
    /CLOUD_RECORD_KIND_CHANGED/,
  );
});

test("cloud edit requires the current revision guard", async () => {
  const current = {
    syncId: "45710e6e-79a5-513f-914d-8a260d758423",
    recordType: "DOCUMENT",
    subtype: "CANON",
    title: "Canon",
    sourceRef: "canon/001_Canon.md",
    status: "APPROVED",
    contentMd: "# Canon",
    contentJson: null,
    contentHash: "old-hash",
  };

  await assert.rejects(
    () => buildCloudRecordEdit(current, "# Canon mới"),
    /CLOUD_RECORD_REVISION_MISSING/,
  );
});

test("cloud skill edits reuse the current skill index while reparsing SKILL.md", async () => {
  const current = {
    syncId: "45710e6e-79a5-513f-914d-8a260d758423",
    cloudId: "cloud-skill-1",
    recordType: "SKILL",
    subtype: "STYLE",
    title: "dialogue-craft",
    sourceRef: "skills/dialogue-craft/SKILL.md",
    status: "ACTIVE",
    contentMd: "---\nname: dialogue-craft\ndescription: Dialogue guidance\n---\n\nWrite natural dialogue.",
    contentJson: {
      name: "dialogue-craft",
      indexing: { category: "STYLE", keywords: ["dialogue"] },
    },
    revision: 3,
  };

  const edited = await buildCloudRecordEdit(
    current,
    "---\nname: dialogue-craft\ndescription: Better dialogue guidance\n---\n\nWrite distinct, natural dialogue.",
  );

  assert.equal(edited.recordType, "SKILL");
  assert.equal(edited.contentJson?.indexing?.category, "STYLE");
  assert.match(edited.contentMd, /distinct, natural dialogue/u);
});

test("Cloud project-data edits parse JSON and retain their protected subtype", async () => {
  const current = {
    syncId: "45710e6e-79a5-513f-914d-8a260d758423",
    cloudId: "cloud-settings-1",
    recordType: "PROJECT_DATA",
    subtype: "PROJECT_SETTINGS",
    title: "Project settings",
    sourceRef: ".novelos/config/novel-os.json",
    status: "SYNC_STATE",
    contentMd: '{"name":"Old"}',
    contentJson: { name: "Old" },
    revision: 4,
  };

  const edited = await buildCloudRecordEdit(
    current,
    '{\n  "name": "New",\n  "language": "vi"\n}',
  );

  assert.equal(edited.recordType, "PROJECT_DATA");
  assert.equal(edited.subtype, "PROJECT_SETTINGS");
  assert.deepEqual(edited.contentJson, { name: "New", language: "vi" });
  assert.equal(edited.contentMd, '{\n  "name": "New",\n  "language": "vi"\n}');
});

test("local Markdown edit does not require a Cloud revision", async () => {
  const current = {
    syncId: "local-record-1",
    recordType: "DOCUMENT",
    subtype: "CANON",
    title: "Canon",
    sourceRef: "canon/001_Canon.md",
    status: "APPROVED",
    contentMd: "# Canon",
    contentJson: null,
    contentHash: "old-hash",
  };

  const edited = await buildLocalRecordEdit(current, "# Canon mới");

  assert.equal(edited.syncId, current.syncId);
  assert.equal(edited.title, "Canon mới");
  assert.equal(edited.revision, undefined);
});
