import assert from "node:assert/strict";
import test from "node:test";
import { recordsForCloudStudioTab } from "../../cloud-workspace/domain/cloud-studio-capabilities.mjs";
import { buildCloudWorkspaceView } from "../../cloud-workspace/domain/cloud-workspace-view.mjs";
import { publicChaptersFromCloudRecords } from "./public-story-snapshot.ts";

test("Cloud publication uses the document chapter number instead of a misleading title or path", () => {
  const chapters = publicChaptersFromCloudRecords([{
    syncId: "chapter-12",
    cloudId: "document-12",
    recordType: "DOCUMENT",
    subtype: "CHAPTER",
    title: "Chương 99 · Tên cũ",
    sourceRef: "drafts/chapter-0003.md",
    status: "APPROVED",
    versionKind: "APPROVED",
    versionId: "approved-12",
    chapterNumber: 12,
    contentMd: "Approved prose",
    contentJson: null,
    contentHash: "hash",
  }]);

  assert.equal(chapters.length, 1);
  assert.equal(chapters[0].number, 12);
  assert.equal(chapters[0].documentId, "document-12");
  assert.equal(chapters[0].approvedVersionId, "approved-12");
});

test("Cloud publication keeps author Working out and sends the exact Approved branch", () => {
  const base = {
    syncId: "chapter-1", cloudId: "document-1", recordType: "DOCUMENT",
    subtype: "CHAPTER", title: "Chương 1", sourceRef: "drafts/001.md",
    chapterNumber: 1, status: "APPROVED", contentJson: null, contentHash: "hash",
  };
  const view = buildCloudWorkspaceView({
    project: { id: "project-1", name: "Story", slug: "story" },
    records: [{ ...base, versionKind: "WORKING", versionId: "working-2", contentMd: "Author Working" }],
    chapterApprovedRecords: [{ ...base, versionKind: "APPROVED", versionId: "approved-1", contentMd: "Approved prose" }],
  });

  const publication = publicChaptersFromCloudRecords(recordsForCloudStudioTab(
    "publishing", view.records, view.chapterRawRecords, view.chapterApprovedRecords,
  ));
  assert.equal(publication.length, 1);
  assert.equal(publication[0].approvedVersionId, "approved-1");
  assert.equal(publication[0].content, "Approved prose");
});
