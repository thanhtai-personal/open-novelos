import test from "node:test";
import assert from "node:assert/strict";
import { parseLocalProjectDataRecord, parseCloudProjectDataForLocalWrite } from "../../workspace-sync/domain/project-data-record.mjs";
import { parseWorkspaceRecord } from "../../workspace-sync/domain/workspace-record-parser.mjs";
import { cloudChapterTimeline } from "./cloud-chapter-timeline.ts";

const chapter = (number, status, versionId) => ({
  syncId: `chapter-${number}`, cloudId: `document-${number}`, subtype: "CHAPTER",
  chapterNumber: number, title: `Chapter ${number}`, status, versionId,
  versionKind: status === "APPROVED" ? "APPROVED" : "WORKING", versionNumber: 1,
  deleted: false, contentJson: {},
});
const profileA = { syncId: "profile-sync-a", cloudId: "profile-a", subtype: "CHARACTER_REFERENCE", title: "A", status: "ACTIVE", sourceRef: "characters/a.md", deleted: false };

test("Cloud Active follows latest written chapter even while its World State is missing", () => {
  const result = cloudChapterTimeline([
    chapter(1, "APPROVED", "version-1"), chapter(2, "RAW", "version-2"),
    { syncId: "arc-current", subtype: "ARC_OUTLINE", status: "APPROVED", title: "Current ARC", versionId: "arc-v2", deleted: false },
    { syncId: "plan-3", subtype: "CHAPTER_OUTLINE", chapterNumber: 3, status: "ACTIVE", title: "Plan 3", deleted: false,
      contentJson: { sourceOutlineVersionId: "arc-v2" } },
  ]);
  assert.equal(result.latestChapter, 2);
  assert.deepEqual(result.points.map((point) => [point.chapter, point.isCurrent, point.projectionStatus]), [
    [1, false, "missing"], [2, true, "missing"], [3, false, "missing"],
  ]);
  assert.equal(result.points[2].sourceStatus, "planned");
});

test("Local timeline never revives a plan from a deleted or replaced outline", () => {
  const oldPlan = { syncId: "plan-old", subtype: "CHAPTER_OUTLINE", chapterNumber: 1,
    status: "APPROVED", title: "Old plan", deleted: false,
    contentJson: { sourceOutlineVersionId: "arc-deleted" } };
  assert.deepEqual(cloudChapterTimeline([oldPlan]).points, []);
  const newArc = { syncId: "arc-new", subtype: "ARC_OUTLINE", title: "New ARC",
    status: "APPROVED", versionId: "arc-new-v1", deleted: false };
  assert.deepEqual(cloudChapterTimeline([newArc, oldPlan]).points, []);
  assert.deepEqual(cloudChapterTimeline([{ ...newArc, versionId: "arc-deleted", deleted: true }, oldPlan]).points, []);
  const livePlan = { ...oldPlan, contentJson: { sourceOutlineVersionId: "arc-new-v1" } };
  assert.deepEqual(cloudChapterTimeline([newArc, livePlan]).points.map((p) => p.sourceStatus), ["planned"]);
});

test("Cloud shows only version-matched chapter projections and keeps old ones stale", () => {
  const checkpoint = {
    syncId: "state", subtype: "CHAPTER_STATE_TIMELINE", deleted: false,
    contentJson: { chapters: [{ chapter: 1, chapterId: "document-1", chapterVersionId: "version-1", projectionStatus: "current", unresolvedCharacters: ["Stale Name"], projections: [
      { id: "document-1::profile-a", characterId: "profile-a", name: "A", stateAfterChapter: { location: "home" } },
    ] }] },
  };
  const current = cloudChapterTimeline([chapter(1, "APPROVED", "version-1"), checkpoint, profileA]);
  assert.equal(current.points[0].projectionStatus, "current");
  assert.deepEqual(current.points[0].projections.map((row) => row.characterId), ["profile-a"]);
  const edited = cloudChapterTimeline([chapter(1, "DRAFT", "version-2"), checkpoint, profileA]);
  assert.equal(edited.points[0].projectionStatus, "stale");
  assert.equal(edited.points[0].projections[0].stale, true);
  assert.deepEqual(edited.points[0].unresolvedCharacters, []);
});

test("Cloud marks dependent later projections stale after an earlier chapter changes", () => {
  const checkpoint = {
    syncId: "state", subtype: "CHAPTER_STATE_TIMELINE", deleted: false,
    contentJson: { chapters: [1, 2, 3].map((chapterNumber) => ({
      chapter: chapterNumber, chapterId: `document-${chapterNumber}`, chapterVersionId: `version-${chapterNumber}`,
      projectionStatus: "current", projections: [{ id: `projection-${chapterNumber}`, characterId: "profile-a", stale: false }],
    })) },
  };
  const result = cloudChapterTimeline([
    chapter(1, "APPROVED", "version-1"), chapter(2, "DRAFT", "version-2-edited"),
    chapter(3, "APPROVED", "version-3"), checkpoint, profileA,
  ]);
  assert.deepEqual(result.points.map((point) => point.projectionStatus), ["current", "stale", "stale"]);
  assert.equal(result.points[2].projections[0].stale, true);
  assert.equal(result.points[2].isCurrent, true);
});

test("Cloud treats a missing character profile as a broken projection link", () => {
  const checkpoint = { syncId: "state", subtype: "CHAPTER_STATE_TIMELINE", deleted: false,
    contentJson: { chapters: [{ chapter: 1, chapterId: "document-1", chapterVersionId: "version-1", projectionStatus: "current",
      projections: [{ id: "document-1::profile-a", characterId: "profile-a", name: "A", stateAfterChapter: {} }] }] } };
  const result = cloudChapterTimeline([chapter(1, "APPROVED", "version-1"), checkpoint]);
  assert.equal(result.points[0].projectionStatus, "failed");
  assert.equal(result.points[0].projections[0].stale, true);
});

test("Cloud accepts a synced Local projection only for the exact manuscript source", () => {
  const checkpoint = { syncId: "state", subtype: "CHAPTER_STATE_TIMELINE", deleted: false,
    contentJson: { chapters: [{ chapter: 1, sourceFiles: ["manuscript/drafts/chapter-0001.md"], sourceHash: "source-hash",
      sourceStatus: "draft", projectionStatus: "current", projections: [{
        id: "chapter-0001::local-profile-a", characterId: "local-profile-a", characterSourcePath: "characters/a.md",
      }] }] } };
  const manuscript = { ...chapter(1, "DRAFT", "cloud-version-1"),
    sourceRef: "manuscript/drafts/chapter-0001.md", contentJson: { timelineSourceHash: "source-hash" } };
  const current = cloudChapterTimeline([manuscript, checkpoint, profileA]);
  assert.equal(current.points[0].projectionStatus, "current");
  assert.equal(current.points[0].projections[0].id, "chapter-0001::local-profile-a");
  const edited = cloudChapterTimeline([{ ...manuscript, contentJson: { timelineSourceHash: "edited-hash" } }, checkpoint, profileA]);
  assert.equal(edited.points[0].projectionStatus, "stale");
});

test("Cloud replays an author correction by profile path after Local sync", () => {
  const manuscript = { ...chapter(1, "DRAFT", "cloud-version-1"),
    sourceRef: "manuscript/drafts/chapter-0001.md", contentJson: { timelineSourceHash: "source-hash" } };
  const checkpoint = { syncId: "state", subtype: "CHAPTER_STATE_TIMELINE", deleted: false,
    contentJson: { chapters: [{ chapter: 1, sourceFiles: [manuscript.sourceRef], sourceHash: "source-hash",
      sourceStatus: "draft", projectionStatus: "current", projections: [{
        id: "chapter-0001::local-profile-a", characterId: "local-profile-a", characterSourcePath: "characters/a.md",
        canonicalName: "A", stateAfterChapter: { location: "road" },
      }] }] } };
  const corrections = { syncId: "corrections", subtype: "CHAPTER_PROJECTION_CORRECTIONS", deleted: false,
    contentJson: { revisions: [{ chapter: 1, characterId: "local-profile-a", characterSourcePath: "characters/a.md",
      sourceHash: "source-hash", revision: 1, patch: { location: "mountain" } }] } };
  const current = cloudChapterTimeline([manuscript, checkpoint, corrections, profileA]);
  assert.equal(current.points[0].projectionStatus, "current");
  assert.equal(current.points[0].projections[0].stateAfterChapter.location, "mountain");
  assert.equal(current.points[0].projections[0].reviewStatus, "author_confirmed");
  const nextChapter = { ...chapter(2, "DRAFT", "cloud-version-2"),
    sourceRef: "manuscript/drafts/chapter-0002.md", contentJson: { timelineSourceHash: "next-hash" } };
  const withDownstream = cloudChapterTimeline([manuscript, nextChapter, { ...checkpoint,
    contentJson: { chapters: [...checkpoint.contentJson.chapters, { chapter: 2,
      sourceFiles: [nextChapter.sourceRef], sourceHash: "next-hash", sourceStatus: "draft",
      projectionStatus: "current", projections: [] }] } }, corrections, profileA]);
  assert.equal(withDownstream.points[1].projectionStatus, "stale");
  const edited = cloudChapterTimeline([{ ...manuscript, contentJson: { timelineSourceHash: "new-source" } }, checkpoint, corrections, profileA]);
  assert.equal(edited.points[0].projectionStatus, "stale");
});

test("Local chapter state and author corrections survive a Cloud sync round trip", async () => {
  const sourceRef = "manuscript/drafts/chapter-0001.md";
  const manuscript = await parseWorkspaceRecord(sourceRef, "# Chương 1\n\nA bước vào thành.\n");
  const sourceHash = manuscript.contentJson.timelineSourceHash;
  const timelinePath = ".novelos/state/timeline/chapter-state-timeline.json";
  const correctionPath = ".novelos/state/timeline/chapter-projection-corrections.json";
  const timeline = await parseLocalProjectDataRecord(timelinePath, JSON.stringify({
    schemaVersion: "2.0", chapters: [{ chapter: 1, sourceFiles: [sourceRef], sourceHash,
      sourceStatus: "draft", projectionStatus: "current", projections: [{
        id: "chapter-0001::local-a", characterId: "local-a", characterSourcePath: "characters/a.md",
        canonicalName: "A", stateAfterChapter: { location: "road" },
      }] }],
  }));
  const correction = await parseLocalProjectDataRecord(correctionPath, JSON.stringify({
    schemaVersion: "1.0", revisions: [{ chapter: 1, characterId: "local-a",
      characterSourcePath: "characters/a.md", sourceHash, revision: 1,
      patch: { location: "city" } }],
  }));
  const records = [
    { ...manuscript, cloudId: "cloud-chapter", versionId: "cloud-version", versionNumber: 1, deleted: false },
    { ...timeline, revision: 1, deleted: false },
    { ...correction, revision: 1, deleted: false },
    profileA,
  ];
  const cloud = cloudChapterTimeline(records);
  assert.equal(cloud.latestChapter, 1);
  assert.equal(cloud.points[0].projectionStatus, "current");
  assert.equal(cloud.points[0].projections[0].stateAfterChapter.location, "city");
  assert.equal(cloud.points[0].projections[0].reviewStatus, "author_confirmed");

  const restoredTimeline = await parseCloudProjectDataForLocalWrite(timelinePath, timeline);
  const restoredCorrection = await parseCloudProjectDataForLocalWrite(correctionPath, correction);
  assert.equal(restoredTimeline.parsed.contentJson.chapters[0].sourceHash, sourceHash);
  assert.equal(restoredCorrection.parsed.contentJson.revisions[0].patch.location, "city");
  const withoutRevisionSource = cloudChapterTimeline([
    records[0], { ...timeline, revision: 2, deleted: false,
      contentJson: { ...timeline.contentJson, chapters: [{ ...timeline.contentJson.chapters[0],
        projections: [{ ...timeline.contentJson.chapters[0].projections[0],
          reviewStatus: "author_confirmed", correctionRevision: 1,
          stateAfterChapter: { location: "city" } }] }] } }, profileA,
  ]);
  assert.equal(withoutRevisionSource.points[0].projectionStatus, "stale");
  assert.deepEqual(withoutRevisionSource.points[0].unresolvedCorrections, ["A"]);
});


test("Cloud invalidates later projections when an earlier written chapter disappears", () => {
  const checkpoint = {
    syncId: "state", subtype: "CHAPTER_STATE_TIMELINE", deleted: false,
    contentJson: { chapters: [1, 2, 3].map((number) => ({
      chapter: number, chapterId: `document-${number}`, chapterVersionId: `version-${number}`,
      sourceStatus: "approved", projectionStatus: "current",
      projections: [{ id: `projection-${number}`, characterId: "profile-a", stale: false }],
    })) },
  };
  const withoutChapterTwo = cloudChapterTimeline([
    chapter(1, "APPROVED", "version-1"), chapter(3, "APPROVED", "version-3"), checkpoint, profileA,
  ]);
  assert.equal(withoutChapterTwo.latestChapter, 3);
  assert.deepEqual(withoutChapterTwo.points.map((point) => [point.chapter, point.projectionStatus]), [
    [1, "current"], [3, "stale"],
  ]);
  assert.equal(withoutChapterTwo.points[1].projections[0].stale, true);

  const restored = cloudChapterTimeline([
    chapter(1, "APPROVED", "version-1"), chapter(2, "APPROVED", "version-2"),
    chapter(3, "APPROVED", "version-3"), checkpoint, profileA,
  ]);
  assert.deepEqual(restored.points.map((point) => point.projectionStatus), [
    "current", "current", "current",
  ]);
});

test("Cloud propagates a stored stale projection to its chapter and dependents", () => {
  const checkpoint = {
    syncId: "state", subtype: "CHAPTER_STATE_TIMELINE", deleted: false,
    contentJson: { chapters: [1, 2].map((number) => ({
      chapter: number, chapterId: `document-${number}`, chapterVersionId: `version-${number}`,
      sourceStatus: "approved", projectionStatus: "current",
      projections: [{ id: `projection-${number}`, characterId: "profile-a", stale: number === 1 }],
    })) },
  };
  const result = cloudChapterTimeline([
    chapter(1, "APPROVED", "version-1"), chapter(2, "APPROVED", "version-2"),
    checkpoint, profileA,
  ]);
  assert.deepEqual(result.points.map((point) => point.projectionStatus), ["stale", "stale"]);
  assert.ok(result.points.every((point) => point.projections[0].stale));
});
