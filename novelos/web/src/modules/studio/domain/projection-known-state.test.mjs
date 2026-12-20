import test from "node:test";
import assert from "node:assert/strict";
import {
  knownStateBeforeChapter,
  normalizeProjectionDerivedFrom,
  normalizeProjectionEvidence,
  projectionConfidence,
  projectionsOfChapter,
  splitChapterCharacterContext,
} from "./projection-known-state.ts";

// Spec §9.1 fixture: ch1 has A and B, ch2 only B, ch3 only A.
// Timeline must have A@1, B@1, B@2, A@3 — and NO A@2.
const points = [
  { chapter: 1, title: "Chương 1", sourceStatus: "approved", projectionStatus: "current",
    chapterVersionId: "version-1", sourceHash: "hash-1",
    projections: [
      { id: "chapter-0001::profile-a", characterId: "profile-a", name: "A",
        characterSourcePath: "characters/a.md", stateAfterChapter: { location: "Làng" } },
      { id: "chapter-0001::profile-b", characterId: "profile-b", name: "B",
        characterSourcePath: "characters/b.md", stateAfterChapter: { location: "Chợ" } },
    ] },
  { chapter: 2, title: "Chương 2", sourceStatus: "approved", projectionStatus: "current",
    chapterVersionId: "version-2", sourceHash: "hash-2",
    projections: [
      { id: "chapter-0002::profile-b", characterId: "profile-b", name: "B",
        characterSourcePath: "characters/b.md", stateAfterChapter: { location: "Núi" },
        changedFields: ["location"],
        evidence: [{ sourceRef: "ch2.md", excerptOrRange: "B lên núi." }] },
    ] },
  { chapter: 3, title: "Chương 3", sourceStatus: "approved", projectionStatus: "current",
    chapterVersionId: "version-3", sourceHash: "hash-3",
    projections: [
      { id: "chapter-0003::profile-a", characterId: "profile-a", name: "A",
        characterSourcePath: "characters/a.md", stateAfterChapter: { location: "Sông" } },
    ] },
  { chapter: 4, title: "Chương 4", sourceStatus: "planned", projectionStatus: "missing",
    projections: [
      { id: "chapter-0004::profile-a", characterId: "profile-a", name: "A",
        stateAfterChapter: { location: "Không đâu" } },
    ] },
];

test("§9.1 known state at chapter 2 returns A@1 and B@2, never A@2", () => {
  const rows = knownStateBeforeChapter(points, 2);
  assert.equal(rows.length, 2);
  const a = rows.find((row) => row.characterId === "profile-a");
  const b = rows.find((row) => row.characterId === "profile-b");
  assert.equal(a?.sourceChapter, 1);
  assert.equal(a?.chapterVersionId, "version-1");
  assert.equal(a?.sourceHash, "hash-1");
  assert.deepEqual(a?.stateAfterChapter, { location: "Làng" });
  assert.equal(a?.usable, true);
  assert.equal(b?.sourceChapter, 2);
  assert.deepEqual(b?.stateAfterChapter, { location: "Núi" });
  assert.deepEqual(b?.changedFields, ["location"]);
  assert.deepEqual(b?.evidence, [{ sourceRef: "ch2.md", sourceHash: "hash-2", excerptOrRange: "B lên núi." }]);
});

test("§9.1 known state at chapter 3 returns A@3 and B@2", () => {
  const rows = knownStateBeforeChapter(points, 3);
  assert.equal(rows.find((row) => row.characterId === "profile-a")?.sourceChapter, 3);
  assert.equal(rows.find((row) => row.characterId === "profile-b")?.sourceChapter, 2);
});

test("known state restricted by characterId returns only that character", () => {
  const rows = knownStateBeforeChapter(points, 3, { characterIds: ["profile-b"] });
  assert.deepEqual(rows.map((row) => row.characterId), ["profile-b"]);
  assert.equal(rows[0]?.sourceChapter, 2);
});

test("known state matches by profile source path when the id differs (Local path-hash ids)", () => {
  const rows = knownStateBeforeChapter(points, 2, { characterSourcePaths: ["characters/a.md"] });
  assert.deepEqual(rows.map((row) => row.characterId), ["profile-a"]);
  assert.equal(rows[0]?.sourceChapter, 1);
});

test("a planned chapter contributes no projection and is not a known state", () => {
  assert.deepEqual(projectionsOfChapter(points, 4).projections, []);
  assert.equal(knownStateBeforeChapter(points, 4).find((row) => row.characterId === "profile-a")?.sourceChapter, 3);
});

test("projectionsOfChapter returns exactly the chapter's own projections", () => {
  const { projections } = projectionsOfChapter(points, 1);
  assert.deepEqual(projections.map((row) => row.characterId), ["profile-a", "profile-b"]);
  assert.deepEqual(projectionsOfChapter(points, 99).projections, []);
});

test("split keeps related-here and known-elsewhere as two separate lists", () => {
  const at2 = splitChapterCharacterContext(points, 2);
  assert.deepEqual(at2.relatedHere.map((row) => row.characterId), ["profile-b"]);
  assert.deepEqual(at2.knownElsewhere.map((row) => row.characterId), ["profile-a"]);
  assert.equal(at2.knownElsewhere[0]?.sourceChapter, 1);
  const at3 = splitChapterCharacterContext(points, 3);
  assert.deepEqual(at3.relatedHere.map((row) => row.characterId), ["profile-a"]);
  assert.deepEqual(at3.knownElsewhere.map((row) => row.characterId), ["profile-b"]);
  assert.equal(at3.knownElsewhere[0]?.sourceChapter, 2);
  // No character appears in both lists.
  for (const ctx of [at2, at3]) {
    const related = new Set(ctx.relatedHere.map((row) => row.characterId));
    assert.equal(ctx.knownElsewhere.some((row) => related.has(row.characterId)), false);
  }
});

test("a stale latest projection is reported with usable false, not silently replaced", () => {
  const stalePoints = [
    { chapter: 1, sourceStatus: "approved", projectionStatus: "current",
      projections: [{ id: "c1::a", characterId: "profile-a", name: "A",
        stateAfterChapter: { location: "Làng" } }] },
    { chapter: 2, sourceStatus: "approved", projectionStatus: "stale",
      projections: [{ id: "c2::a", characterId: "profile-a", name: "A", stale: true,
        stateAfterChapter: { location: "Núi" } }] },
  ];
  const rows = knownStateBeforeChapter(stalePoints, 2);
  assert.equal(rows.length, 1);
  assert.equal(rows[0]?.sourceChapter, 2);
  assert.equal(rows[0]?.stale, true);
  assert.equal(rows[0]?.usable, false);
  assert.deepEqual(rows[0]?.stateAfterChapter, { location: "Núi" });
});

test("confidence: stale wins, then author confirmation, then settled snapshot, then provisional", () => {
  const point = { sourceStatus: "approved", projectionStatus: "current" };
  assert.equal(projectionConfidence({ id: "x", characterId: "a", stale: true }, point), "stale");
  assert.equal(projectionConfidence({ id: "x", characterId: "a", reviewStatus: "author_confirmed" }, point), "author_confirmed");
  assert.equal(projectionConfidence({ id: "x", characterId: "a", derivedFrom: "settled-narrative-snapshot" }, point), "settled_snapshot");
  assert.equal(projectionConfidence({ id: "x", characterId: "a", derivedFrom: "ai" },
    { sourceStatus: "raw", projectionStatus: "current" }), "provisional");
  assert.equal(projectionConfidence({ id: "x", characterId: "a", derivedFrom: "ai-projection" }, point), "ai");
  assert.equal(normalizeProjectionDerivedFrom("carried-forward"), "ai");
  assert.equal(normalizeProjectionDerivedFrom("settled_narrative_snapshot"), "settled_narrative_snapshot");
});

test("string evidence normalizes to objects pinned to the point source hash", () => {
  assert.deepEqual(
    normalizeProjectionEvidence(["Tam Sơn bước qua cổng."], "hash-1"),
    [{ sourceHash: "hash-1", excerptOrRange: "Tam Sơn bước qua cổng." }],
  );
});

test("§9.6 a lookup never creates a projection: the input is unchanged", () => {
  const before = JSON.stringify(points);
  knownStateBeforeChapter(points, 3);
  splitChapterCharacterContext(points, 2);
  projectionsOfChapter(points, 1);
  assert.equal(JSON.stringify(points), before);
});
