import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { upsertNovelOsSyncEnvelope } from "../../../../../shared/story-markdown/sync-envelope.mjs";
import { hashSyncRecord } from "../../../../../shared/story-markdown/sync-record.mjs";
import { parseWorkspaceRecord } from "./workspace-record-parser.mjs";

test("chapter sync records retain the exact source hash used by the Local timeline", async () => {
  const prose = "# Chương 1\n\nA đến thành.\n";
  const record = await parseWorkspaceRecord("manuscript/drafts/chapter-0001.md", prose);
  assert.equal(record.subtype, "CHAPTER");
  assert.equal(record.contentJson.timelineSourceHash, createHash("sha256").update(prose.trimEnd()).digest("hex"));
  const edited = await parseWorkspaceRecord(record.sourceRef, prose.replace("A đến", "A rời"));
  assert.notEqual(edited.contentJson.timelineSourceHash, record.contentJson.timelineSourceHash);
});

test("preserves canonical idea identity and source metadata for Cloud sync", async () => {
  const record = await parseWorkspaceRecord(
    "ideas/items/IDEA-0007_test.md",
    `# IDEA-0007 — Test
**Idea ID:** \`IDEA-0007\`
**Status:** \`CANDIDATE\`
**Creative scope:** \`SCENE\`
**Priority:** \`HIGH\`
**Tags:** \`hook, pressure\`
**Owner links:** \`canon/05-dan-y/010.md\`

## Tóm tắt

Một ý tưởng thử.
`,
    "c0aa8adb-6152-50fe-b6de-04b6ac9a303b",
  );

  assert.equal(record.contentJson.canonicalId, "IDEA-0007");
  assert.equal(record.contentJson.sourceStatus, "CANDIDATE");
  assert.equal(record.contentJson.workflowStatus, "CONSIDERED");
  assert.equal(record.contentJson.creativeScope, "SCENE");
  assert.equal(record.contentJson.priority, "HIGH");
  assert.deepEqual(record.contentJson.tags, ["hook", "pressure"]);
});

test("round-trips a Cloud idea whose database metadata differs from Markdown", async () => {
  const syncId = "58914f8f-aa36-550b-b78c-63ccc045c4f5";
  const sourceRef = `ideas/items/${syncId}.md`;
  const markdown = `# Ghi chú do AI tạo\n\nMột possibility chưa có trường Status trong Markdown.\n`;
  const natural = await parseWorkspaceRecord(sourceRef, markdown, syncId);
  const cloudRecord = {
    ...natural,
    title: "Living Outline candidate từ Cloud",
    status: "ACTIVE",
    subtype: "IDEA",
  };
  cloudRecord.contentHash = await hashSyncRecord(cloudRecord);

  const serialized = upsertNovelOsSyncEnvelope(natural.contentMd, {
    syncId,
    title: cloudRecord.title,
    status: cloudRecord.status,
    subtype: cloudRecord.subtype,
    naturalHash: natural.contentHash,
  });
  const reparsed = await parseWorkspaceRecord(sourceRef, serialized);

  assert.equal(reparsed.title, cloudRecord.title);
  assert.equal(reparsed.status, cloudRecord.status);
  assert.equal(reparsed.contentHash, cloudRecord.contentHash);

  const edited = serialized.replace("possibility chưa có", "possibility tác giả đã sửa và chưa có");
  const reparsedEdited = await parseWorkspaceRecord(sourceRef, edited);
  assert.equal(reparsedEdited.title, "Ghi chú do AI tạo");
  assert.notEqual(reparsedEdited.contentHash, cloudRecord.contentHash);
});

test("preserves the curated motif graph for Cloud sync", async () => {
  const record = await parseWorkspaceRecord(
    "motifs/MOTIF-001.md",
    `# Giấu giá phải trả
**Motif ID:** \`MOTIF-001\`
**Category:** \`FORESHADOWING\`
**Compatible motifs:** \`MOTIF-002\`
**Conflicting motifs:** \`MOTIF-009\`
**Repetition family:** \`hidden-cost\`

**Dùng tốt khi:** hậu quả đã được gieo.
**Tránh khi:** chỉ dùng để lừa độc giả.
`,
    "8245f313-3792-5f62-b2dd-6cd1e3b595ec",
  );

  assert.deepEqual(record.contentJson.compatibleMotifs, ["MOTIF-002"]);
  assert.deepEqual(record.contentJson.conflictingMotifs, ["MOTIF-009"]);
  assert.equal(record.contentJson.repetitionFamily, "hidden-cost");
  assert.deepEqual(record.contentJson.applicableContexts, [
    "hậu quả đã được gieo.",
  ]);
});

test("publishing progress Markdown is a syncable project document", async () => {
  const record = await parseWorkspaceRecord(
    "publishing/theo-doi-tien-do-dang.md",
    "# Theo dõi tiến độ đăng\n\n| platform | status |\n|---|---|\n",
  );
  assert.equal(record.recordType, "DOCUMENT");
  assert.equal(record.subtype, "PUBLISHING_TRACKER");
});

test("parses a project skill entrypoint and sidecar as one SKILL record", async () => {
  const index = {
    schemaVersion: "1.0",
    name: "scene-tension-project-override",
    indexing: {
      category: "SCENE_WRITING",
      keywords: ["tension"],
      triggerPhrases: ["increase tension"],
      negativeTriggers: ["database"],
      taskTypes: ["write_chapter"],
      writingFacets: ["tension"],
    },
  };
  const record = await parseWorkspaceRecord(
    "skills/scene-tension-project-override/SKILL.md",
    `---\nname: scene-tension-project-override\ndescription: Project tension guidance.\n---\n\n# Scene tension\n`,
    "8b067d57-eb3b-5a3b-acfd-465cae4e9c4e",
    index,
  );

  assert.equal(record.recordType, "SKILL");
  assert.equal(record.subtype, "SCENE_WRITING");
  assert.equal(record.title, "scene-tension-project-override");
  assert.deepEqual(record.contentJson, index);
});

test("rejects system and malformed skill destinations", async () => {
  assert.equal(await parseWorkspaceRecord(
    "skills/../system/SKILL.md", "# Unsafe", undefined, {},
  ), null);
  assert.equal(await parseWorkspaceRecord(
    "@novelos/skills/system/SKILL.md", "# Unsafe", undefined, {},
  ), null);
});

test("does not classify README files in any manuscript lifecycle folder as chapters", async () => {
  for (const sourceRef of [
    "manuscript/raw/README.md",
    "manuscript/drafts/README.md",
    "manuscript/ready/README.md",
    "manuscript/raw/nested/README.md",
    "canon/06-danh-sach-chuong/README.md",
  ]) {
    assert.equal(await parseWorkspaceRecord(sourceRef, "# Chapter instructions\n"), null, sourceRef);
  }
});

test("keeps SKILL content hashes stable when sidecar object keys are reordered", async () => {
  const markdown = `---\nname: stable-skill\ndescription: Stable bundle.\n---\n\n# Stable\n`;
  const first = await parseWorkspaceRecord(
    "skills/stable-skill/SKILL.md", markdown, undefined,
    { name: "stable-skill", indexing: { category: "STYLE", keywords: ["voice"], taskTypes: ["write_chapter"] } },
  );
  const second = await parseWorkspaceRecord(
    "skills/stable-skill/SKILL.md", markdown, undefined,
    { indexing: { taskTypes: ["write_chapter"], keywords: ["voice"], category: "STYLE" }, name: "stable-skill" },
  );
  assert.equal(first.contentHash, second.contentHash, "Second unchanged sync must classify as NOOP");
});

test("loads syncable outline structure from Local record metadata and hashes canon references", async () => {
  const sourceRef = "outlines/story-l1.md";
  const syncId = "d0ad992f-0699-5ca5-8576-82b777d32583";
  const markdown = "## 1. Opening\nA broad opening movement.\n";
  const unit = {
    stableId: "l1-001",
    type: "macro",
    title: "Opening",
    summary: "A broad opening movement.",
    order: 1,
    parentId: null,
  };
  const withoutReferences = await parseWorkspaceRecord(
    sourceRef,
    markdown,
    syncId,
    undefined,
    {
      formatVersion: 1,
      syncId,
      contentJson: { resolutionLevel: 1, outlineUnits: [{ ...unit, references: [] }] },
    },
  );
  const reference = {
    type: "CANON",
    id: "owner:document:fcd857e9-5097-5b89-802e-e23bac131e63",
    graphNodeId: "owner:document:fcd857e9-5097-5b89-802e-e23bac131e63",
    ownerType: "DOCUMENT",
    ownerId: "fcd857e9-5097-5b89-802e-e23bac131e63",
    sourcePath: "canon/world.md",
    ownerSourcePath: "canon/world.md",
    targetKind: "canon",
  };
  const withReferences = await parseWorkspaceRecord(
    sourceRef,
    markdown,
    syncId,
    undefined,
    {
      formatVersion: 1,
      syncId,
      contentJson: { resolutionLevel: 1, outlineUnits: [{ ...unit, references: [reference] }] },
    },
  );

  assert.deepEqual(withReferences.contentJson.outlineUnits[0].references, [reference]);
  assert.notEqual(withReferences.contentHash, withoutReferences.contentHash);
});
