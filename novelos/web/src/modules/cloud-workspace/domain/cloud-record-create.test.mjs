import assert from "node:assert/strict";
import test from "node:test";
import { buildNewCloudRecord, canCreateCloudRecord } from "./cloud-record-create.mjs";

const SYNC_ID = "8245f313-3792-5f62-b2dd-6cd1e3b595ec";

test("supports creating the Cloud record kinds exposed by authoring tabs", () => {
  for (const tab of ["editor", "outline", "ideas", "plans", "raw", "drafts", "source", "style", "state", "worldHistory", "timeline", "foreshadowing"]) {
    assert.equal(canCreateCloudRecord(tab), true, tab);
  }
  assert.equal(canCreateCloudRecord("audits"), false);
  assert.equal(canCreateCloudRecord("publishing"), false);
});

test("builds a draft chapter record in a safe, parser-recognized Cloud path", async () => {
  const record = await buildNewCloudRecord("editor", "  Chương mở đầu  ", "Nội dung chương.", [], SYNC_ID);
  assert.equal(record.recordType, "DOCUMENT");
  assert.equal(record.subtype, "CHAPTER");
  assert.equal(record.status, "DRAFT");
  assert.match(record.sourceRef, /^manuscript\/drafts\/chuong-mo-dau--[a-f0-9]{10}\.md$/u);
  assert.match(record.contentMd, /^# Chương mở đầu/mu);
  assert.match(record.contentMd, /Nội dung chương/u);
  assert.equal(record.syncId, SYNC_ID);
});

test("maps the outline, idea, chapter-plan, and foreshadowing tabs to their correct subtypes", async () => {
  const cases = [
    ["outline", "DOCUMENT", "ARC_OUTLINE", "outlines/"],
    ["ideas", "IDEA", "IDEA", "ideas/items/"],
    ["plans", "DOCUMENT", "CHAPTER_OUTLINE", "canon/06-danh-sach-chuong/"],
    ["foreshadowing", "DOCUMENT", "THREAD", "canon/07-phuc-but/"],
    ["style", "DOCUMENT", "STYLE_GUIDE", "writing-profile/"],
    ["worldHistory", "ENTITY", "WORLD", "worlds/"],
  ];
  for (const [tab, recordType, subtype, pathPrefix] of cases) {
    const record = await buildNewCloudRecord(tab, "Một mục mới", "Nội dung.", [], SYNC_ID);
    assert.equal(record.recordType, recordType, tab);
    assert.equal(record.subtype, subtype, tab);
    assert.ok(record.sourceRef.startsWith(pathPrefix), tab);
    assert.notEqual(record.status, "APPROVED", tab);
  }
});

test("rejects unsupported tabs, empty titles, and path collisions", async () => {
  await assert.rejects(buildNewCloudRecord("audits", "Không được tạo", "", [], SYNC_ID), /CLOUD_RECORD_CREATE_UNSUPPORTED/u);
  await assert.rejects(buildNewCloudRecord("editor", "  ", "", [], SYNC_ID), /CLOUD_RECORD_TITLE_REQUIRED/u);
  const existing = await buildNewCloudRecord("editor", "Mục trùng", "", [], SYNC_ID);
  await assert.rejects(
    buildNewCloudRecord("editor", "Mục trùng", "Khác", [existing], SYNC_ID),
    /CLOUD_RECORD_SOURCE_REF_EXISTS/u,
  );
});

