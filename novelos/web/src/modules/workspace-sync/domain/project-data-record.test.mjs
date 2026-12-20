import assert from "node:assert/strict";
import test from "node:test";
import { parseLocalProjectDataRecord } from "./project-data-record.mjs";

test("parses allowlisted project JSON as a stable Cloud-sync record", async () => {
  const sourceRef = ".novelos/plans/scenes/chapter-0001.json";
  const first = await parseLocalProjectDataRecord(sourceRef, '{"scenes":[],"title":"First"}');
  const reformatted = await parseLocalProjectDataRecord(sourceRef, '{\n  "title": "First",\n  "scenes": []\n}');

  assert.equal(first.recordType, "PROJECT_DATA");
  assert.equal(first.subtype, "SCENE_PLAN");
  assert.equal(first.sourceRef, sourceRef);
  assert.equal(first.syncId, reformatted.syncId);
  assert.equal(first.contentMd, '{"scenes":[],"title":"First"}');
  assert.equal(first.contentHash, reformatted.contentHash);
  assert.deepEqual(first.contentJson, { scenes: [], title: "First" });
  assert.deepEqual(reformatted.contentJson, first.contentJson);
  const remapped = await parseLocalProjectDataRecord(sourceRef, '{"scenes":[],"title":"First"}', "d0ad992f-0699-5ca5-8576-82b777d32583");
  assert.equal(remapped.syncId, "d0ad992f-0699-5ca5-8576-82b777d32583");
});

test("maps chapter-list artifacts while refusing unrelated runtime JSON", async () => {
  const record = await parseLocalProjectDataRecord(
    ".novelos/plans/chapter-list/draft.json",
    '{"rows":[]}',
  );
  assert.equal(record.subtype, "CHAPTER_LIST_DRAFT");
  const chapterPlan = await parseLocalProjectDataRecord(
    ".novelos/plans/chapters/chapter-0001.proposal.json",
    '{"title":"First"}',
  );
  assert.equal(chapterPlan.subtype, "CHAPTER_PLAN_PROPOSAL");
  assert.equal(await parseLocalProjectDataRecord(".novelos/ai-jobs/job.json", "{}"), null);
  assert.equal(await parseLocalProjectDataRecord("package.json", "{}"), null);
});

test("maps derived timeline and character state so AI refreshes can sync Local-first", async () => {
  const character = await parseLocalProjectDataRecord(
    ".novelos/state/characters/characters.json",
    '{"characters":[]}',
  );
  const timeline = await parseLocalProjectDataRecord(
    ".novelos/state/timeline/timeline.json",
    '{"events":[]}',
  );
  const chapterTimeline = await parseLocalProjectDataRecord(
    ".novelos/state/timeline/chapter-state-timeline.json",
    '{"chapters":[]}',
  );
  assert.equal(character.subtype, "CHARACTER_STATE");
  assert.equal(timeline.subtype, "TIMELINE_STATE");
  assert.equal(chapterTimeline.subtype, "CHAPTER_STATE_TIMELINE");
  const corrections = await parseLocalProjectDataRecord(
    ".novelos/state/timeline/chapter-projection-corrections.json",
    '{"schemaVersion":"1.0","revisions":[]}',
  );
  assert.equal(corrections.subtype, "CHAPTER_PROJECTION_CORRECTIONS");
});

test("rejects malformed or non-object project JSON without writing it as sync content", async () => {
  await assert.rejects(
    () => parseLocalProjectDataRecord(".novelos/plans/scenes/chapter-0001.json", "{"),
    /PROJECT_DATA_JSON_INVALID/u,
  );
  await assert.rejects(
    () => parseLocalProjectDataRecord(".novelos/plans/scenes/chapter-0001.json", "[]"),
    /PROJECT_DATA_JSON_INVALID/u,
  );
});


test("accepts Cloud project JSON with metadata differing from parser defaults", async () => {
  const sourceRef = ".novelos/plans/chapter-list/draft.json";
  const parsed = await parseLocalProjectDataRecord(sourceRef, '{"rows":[{"chapter":1}]}');
  const { hashSyncRecord } = await import("../../../../../shared/story-markdown/sync-record.mjs");
  const cloud = { ...parsed, title: "Author chapter registry", status: "APPROVED" };
  cloud.contentHash = await hashSyncRecord(cloud);
  const { parseCloudProjectDataForLocalWrite } = await import("./project-data-record.mjs");
  const restored = await parseCloudProjectDataForLocalWrite(sourceRef, cloud);
  assert.deepEqual(restored.parsed.contentJson, cloud.contentJson);
  assert.equal(restored.content, cloud.contentMd);
});

test("recovers a broken Cloud text mirror using hash-verified structured JSON", async () => {
  const sourceRef = ".novelos/plans/chapter-list/draft.json";
  const parsed = await parseLocalProjectDataRecord(sourceRef, '{"rows":[{"chapter":1}]}');
  const { parseCloudProjectDataForLocalWrite } = await import("./project-data-record.mjs");
  const restored = await parseCloudProjectDataForLocalWrite(sourceRef, { ...parsed, contentMd: "broken JSON" });
  assert.deepEqual(JSON.parse(restored.content), parsed.contentJson);
});

test("rejects Cloud JSON when neither content source matches the committed hash", async () => {
  const sourceRef = ".novelos/plans/chapter-list/draft.json";
  const parsed = await parseLocalProjectDataRecord(sourceRef, '{"rows":[{"chapter":1}]}');
  const { parseCloudProjectDataForLocalWrite } = await import("./project-data-record.mjs");
  await assert.rejects(
    () => parseCloudProjectDataForLocalWrite(sourceRef, {
      ...parsed, contentMd: '{"rows":[]}', contentJson: { rows: [] },
    }),
    /PROJECT_DATA_SYNC_CONTENT_INVALID/u,
  );
});
