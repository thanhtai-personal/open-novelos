import assert from "node:assert/strict";
import test from "node:test";
import {
  cloudStudioCapability,
  cloudTabNeedsWorkspaceSnapshot,
  cloudTabNeedsLocalWorkspaceRecords,
  hasAuthorChapterWorking,
  recordsForCloudStudioTab,
} from "./cloud-studio-capabilities.mjs";

const ALL_STUDIO_TABS = [
  "editor", "overview", "outline", "ideas", "reviews", "plans", "raw", "drafts",
  "publishing", "source", "structure", "audits", "state", "worldHistory",
  "timeline", "foreshadowing", "style", "codex", "patches", "statistics",
  "settings", "aiConfig", "sync",
];

test("every Studio navigation item remains visible in Cloud mode", () => {
  assert.equal(
    ALL_STUDIO_TABS.every((tab) => cloudStudioCapability(tab).visible),
    true,
  );
});

test("projects Cloud chapter records into the editor and chapter list", () => {
  const records = [
    record("chapter", "DOCUMENT", "CHAPTER", "DRAFT", "manuscript/drafts/001.md"),
    record("plan", "DOCUMENT", "CHAPTER_OUTLINE", "APPROVED", "canon/06-danh-sach-chuong/list.md"),
    record("canon", "DOCUMENT", "CANON", "APPROVED", "canon/world.md"),
  ];

  assert.deepEqual(recordsForCloudStudioTab("editor", records).map(id), ["chapter"]);
  assert.deepEqual(recordsForCloudStudioTab("plans", records).map(id), ["plan"]);
  assert.deepEqual(recordsForCloudStudioTab("state", records).map(id), ["canon"]);
});

test("Cloud outline documents exclude deprecated and superseded records", () => {
  const records = [
    record("current", "DOCUMENT", "ARC_OUTLINE", "ACTIVE", "outlines/current.md"),
    record("deprecated", "DOCUMENT", "ARC_OUTLINE", "DEPRECATED", "outlines/old.md"),
    record("superseded", "DOCUMENT", "ARC_OUTLINE", "SUPERSEDED", "outlines/superseded.md"),
  ];

  assert.deepEqual(recordsForCloudStudioTab("outline", records).map(id), ["current"]);
});

test("chapter tabs do not list README files from any manuscript lifecycle folder", () => {
  const records = [
    record("raw-chapter", "DOCUMENT", "CHAPTER", "RAW", "manuscript/raw/001-open.md"),
    record("raw-readme", "DOCUMENT", "CHAPTER", "RAW", "manuscript/raw/README.md"),
    record("draft-readme", "DOCUMENT", "CHAPTER", "DRAFT", "manuscript/drafts/README.md"),
    record("ready-readme", "DOCUMENT", "CHAPTER", "APPROVED", "manuscript/ready/nested/README.md"),
    record("chapter-outline-readme", "DOCUMENT", "CHAPTER_OUTLINE", "DRAFT", "canon/06-danh-sach-chuong/README.md"),
  ];

  assert.deepEqual(recordsForCloudStudioTab("raw", records).map(id), ["raw-chapter"]);
  assert.deepEqual(recordsForCloudStudioTab("drafts", records).map(id), []);
  assert.deepEqual(recordsForCloudStudioTab("publishing", records).map(id), []);
  assert.deepEqual(recordsForCloudStudioTab("plans", records).map(id), []);
  assert.deepEqual(recordsForCloudStudioTab("source", records).map(id), ["raw-chapter"]);
});

test("paged metadata still hides README in editor and raw tabs", () => {
  // Both records come from the paginated API instead of the old snapshot.
  const metadata = [
    record("chapter-1", "DOCUMENT", "CHAPTER", "RAW", "manuscript/drafts/chapter-0001.md"),
    record("draft-guide", "DOCUMENT", "CHAPTER", "DRAFT", "manuscript/drafts/README.md"),
    record("raw-guide", "DOCUMENT", "CHAPTER", "RAW", "manuscript\\raw\\ReadMe.MD"),
  ];
  assert.deepEqual(recordsForCloudStudioTab("editor", metadata).map(id), ["chapter-1"]);
  assert.deepEqual(recordsForCloudStudioTab("raw", metadata).map(id), ["chapter-1"]);
  assert.deepEqual(recordsForCloudStudioTab("source", metadata).map(id), ["chapter-1"]);
});

test("Raw archive reads the separate Raw branch without duplicating the sync owner in other tabs", () => {
  const approved = record("chapter", "DOCUMENT", "CHAPTER", "APPROVED", "manuscript/drafts/001.md");
  const raw = { ...approved, status: "RAW", versionKind: "RAW", versionId: "raw-2", contentMd: "Raw prose" };
  assert.deepEqual(recordsForCloudStudioTab("raw", [approved], [raw]).map((row) => row.versionId), ["raw-2"]);
  assert.deepEqual(recordsForCloudStudioTab("editor", [approved], [raw]).map((row) => row.status), ["APPROVED"]);
  assert.deepEqual(recordsForCloudStudioTab("source", [approved], [raw]).map((row) => row.status), ["APPROVED"]);
});

test("publishing reads Approved branch while editor keeps author Working", () => {
  const working = { ...record("chapter", "DOCUMENT", "CHAPTER", "APPROVED", "manuscript/drafts/001.md"),
    versionKind: "WORKING", versionId: "working-3", contentMd: "Author Working" };
  const approved = { ...working, versionKind: "APPROVED", versionId: "approved-1", contentMd: "Approved prose" };
  assert.deepEqual(recordsForCloudStudioTab("editor", [working], [], [approved]).map((row) => row.versionId), ["working-3"]);
  assert.deepEqual(recordsForCloudStudioTab("publishing", [working], [], [approved]).map((row) => row.versionId), ["approved-1"]);
});

test("a Raw branch only offers a new author copy when no Working copy is active", () => {
  const raw = { ...record("chapter", "DOCUMENT", "CHAPTER", "RAW", "manuscript/drafts/001.md"), versionKind: "RAW" };
  const working = { ...raw, status: "DRAFT", versionKind: "WORKING" };
  assert.equal(hasAuthorChapterWorking([raw], raw.syncId), false);
  assert.equal(hasAuthorChapterWorking([working], raw.syncId), true);
  assert.equal(hasAuthorChapterWorking([{ ...working, syncId: "other" }], raw.syncId), false);
});

test("Local-dependent tools stay visible and request permission only on action", () => {
  assert.deepEqual(cloudStudioCapability("codex"), {
    visible: true,
    kind: "local-permission",
  });
  assert.deepEqual(cloudStudioCapability("patches"), {
    visible: true,
    kind: "local-permission",
  });
});

test("the review inbox remains a Cloud capability so pending GPT proposals are visible", () => {
  assert.deepEqual(cloudStudioCapability("reviews"), {
    visible: true,
    kind: "cloud-review",
  });
});

test("Source & Sync renders as an embedded Cloud Studio capability", () => {
  assert.deepEqual(cloudStudioCapability("sync"), {
    visible: true,
    kind: "workspace-sync",
  });
});

test("outline, chapter list, and foreshadowing use the persisted unified graph", () => {
  for (const tab of ["outline", "plans", "foreshadowing"]) {
    assert.deepEqual(cloudStudioCapability(tab), {
      visible: true,
      kind: "cloud-graph",
    });
  }
});

test("Cloud overview is a summary screen rather than the chapter editor", () => {
  assert.deepEqual(cloudStudioCapability("overview"), {
    visible: true,
    kind: "cloud-summary",
  });
});

test("AI configuration does not load the workspace snapshot", () => {
  assert.deepEqual(cloudStudioCapability("aiConfig"), {
    visible: true,
    kind: "cloud-summary",
  });
  assert.equal(cloudTabNeedsWorkspaceSnapshot("aiConfig"), false);
});

test("Cloud timeline navigates by keyset without triggering a full snapshot", () => {
  assert.equal(cloudTabNeedsWorkspaceSnapshot("timeline"), false);
  assert.equal(cloudStudioCapability("timeline").kind, "cloud-records");
});

test("Cloud graph screens never download the full workspace snapshot", () => {
  assert.equal(cloudTabNeedsWorkspaceSnapshot("publishing"), false);
  for (const tab of ALL_STUDIO_TABS) {
    assert.equal(cloudTabNeedsWorkspaceSnapshot(tab), false, `${tab} must not download full content`);
  }
});

test("Local editor and timeline keep local scans independent of Cloud optimization", () => {
  for (const tab of ["editor", "ideas", "raw", "drafts", "source", "worldHistory", "outline", "publishing", "statistics", "timeline", "overview"]) {
    assert.equal(cloudTabNeedsLocalWorkspaceRecords(tab), true);
  }
  for (const tab of ["settings", "aiConfig", "sync", "reviews"]) {
    assert.equal(cloudTabNeedsLocalWorkspaceRecords(tab), false);
  }
});

function record(syncId, recordType, subtype, status, sourceRef) {
  return { syncId, recordType, subtype, status, sourceRef, deleted: false };
}

function id(record) {
  return record.syncId;
}
