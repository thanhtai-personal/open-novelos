import test from "node:test";
import assert from "node:assert/strict";
import {
  chapterPointFromNarrativeSnapshot,
  chapterPointsForOutline,
  chapterTimelineMatchesChapterList,
  createChapterTimelinePoint,
  latestProjectionBeforeChapter,
  latestProjectionNodesBeforeChapter,
  markCurrentChapter,
  mergeCharacterState,
  normalizeProjectionDerivedFrom,
  normalizeProjectionEvidence,
  projectTimelineProjectionNodes,
  reconcileChapterTimeline,
  rebuildChapterTimeline,
} from "./chapter-state-timeline.mjs";

test("chapter points stay indexed to outline nodes and only the highest written chapter is active", () => {
  const { latestChapter, points } = markCurrentChapter([
    createChapterTimelinePoint({ chapter: 2, outlineNodeIds: ["arc-a"], characters: { "Lạc Tam Sơn": { location: "y phòng" } } }),
    createChapterTimelinePoint({ chapter: 5, outlineNodeIds: ["arc-a", "arc-b"], sourceStatus: "raw" }),
  ]);

  assert.equal(latestChapter, 5);
  assert.equal(points.find((point) => point.chapter === 2).isCurrent, false);
  assert.equal(points.find((point) => point.chapter === 5).isCurrent, true);
  assert.deepEqual(chapterPointsForOutline(points, "arc-b").map((point) => point.chapter), [5]);
  assert.deepEqual(chapterPointsForOutline(points, "__unassigned__"), []);
});

test("planned chapter points follow the chapter list but never replace the latest written point", () => {
  const { latestChapter, points } = markCurrentChapter([
    createChapterTimelinePoint({ chapter: 4, sourceStatus: "draft" }),
    createChapterTimelinePoint({ chapter: 7, sourceStatus: "planned" }),
  ]);

  assert.equal(latestChapter, 4);
  assert.equal(points.find((point) => point.chapter === 4).isCurrent, true);
  assert.equal(points.find((point) => point.chapter === 7).isCurrent, false);
});

test("timeline freshness follows planned chapter membership, titles, and outline assignments", () => {
  const points = [createChapterTimelinePoint({
    chapter: 8,
    title: "Hậu chiến",
    sourceStatus: "planned",
    outlineNodeIds: ["arc-a"],
  })];
  assert.equal(chapterTimelineMatchesChapterList(points, new Map([[8, { title: "Hậu chiến", outlineNodeIds: ["arc-a"] }]])), true);
  assert.equal(chapterTimelineMatchesChapterList(points, new Map([[8, { title: "Hồi kết", outlineNodeIds: ["arc-a"] }]])), false);
  assert.equal(chapterTimelineMatchesChapterList(points, new Map([[8, { title: "Hậu chiến", outlineNodeIds: ["arc-b"] }]])), false);
  assert.equal(chapterTimelineMatchesChapterList(points, new Map()), false);
});

test("character projections carry forward earlier values without overwriting them with empty extraction fields", () => {
  const state = mergeCharacterState({
    "Lạc Tam Sơn": { cultivation: "chưa nhập Luyện Khí", location: "ngoại viện", relationship: "đồng minh" },
  }, [{ name: "Lạc Tam Sơn", location: "phòng đối kinh", cultivation: null, condition: "kiệt sức", stateSummary: "đã bị quản sự tra hỏi" }]);

  assert.deepEqual(state["Lạc Tam Sơn"], {
    cultivation: "chưa nhập Luyện Khí",
    location: "phòng đối kinh",
    relationship: "đồng minh",
    condition: "kiệt sức",
    stateSummary: "đã bị quản sự tra hỏi",
  });
});

test("timeline context uses the latest point before the target chapter and returns character continuity fields", () => {
  const points = markCurrentChapter([
    createChapterTimelinePoint({ chapter: 4, characters: { "Lạc Tam Sơn": { cultivation: "Cảm Khí", location: "tĩnh thất", condition: "mệt" } } }),
  ]).points;
  const projection = latestProjectionBeforeChapter(points, 5, { relevantNames: ["Lạc Tam Sơn"] });

  assert.equal(projection.chapter, 4);
  assert.equal(projection.characters[0].cultivation, "Cảm Khí");
  assert.equal(projection.characters[0].location, "tĩnh thất");
  assert.equal(projection.characters[0].condition, "mệt");
});

test("generation context uses the latest written state, skipping later planned placeholders", () => {
  const points = [
    createChapterTimelinePoint({ chapter: 4, sourceStatus: "ready", characters: { A: { location: "Tông môn" } } }),
    createChapterTimelinePoint({ chapter: 6, sourceStatus: "planned", characters: { A: { location: "Tông môn" } }, derivedFrom: "carried-forward" }),
  ];

  assert.equal(latestProjectionBeforeChapter(points, 7).chapter, 4);
});

test("a chapter has only its relevant character projections while known state can come from an earlier chapter", async () => {
  const sources = [1, 2, 3].map((chapter) => ({
    chapter, paths: [`manuscript/drafts/Chuong-${chapter}.md`], hash: `hash-${chapter}`,
    status: "draft", text: `Chapter ${chapter}`,
  }));
  const result = await rebuildChapterTimeline({
    sources,
    resolveCharacter: (name) => ({ A: "profile-a", B: "profile-b" })[name] ?? null,
    projectChapter: async ({ chapter, previous }) => ({
      characters: mergeCharacterState(previous, chapter.chapter === 1
        ? [{ name: "A", location: "home" }, { name: "B", location: "gate" }]
        : chapter.chapter === 2 ? [{ name: "B", location: "road" }] : [{ name: "A", location: "tower" }]),
      relevantCharacters: chapter.chapter === 1
        ? [{ name: "A", location: "home", relevance: "appears", evidence: [{ sourceRef: "chapter-1" }] }, { name: "B", location: "gate", relevance: "appears", evidence: [{ sourceRef: "chapter-1" }] }]
        : chapter.chapter === 2
          ? [{ name: "B", location: "road", relevance: "appears", evidence: [{ sourceRef: "chapter-2" }] }]
          : [{ name: "A", location: "tower", relevance: "appears", evidence: [{ sourceRef: "chapter-3" }] }],
    }),
  });

  assert.deepEqual(result.points.map((point) => point.projections.map((row) => row.characterId)), [
    ["profile-a", "profile-b"], ["profile-b"], ["profile-a"],
  ]);
  assert.equal(result.points[1].projections[0].id, "chapter-0002::profile-b");
  assert.equal(result.points[1].projections[0].stateAfterChapter.location, "road");
  assert.equal(result.points[1].projectionStatus, "current");
  assert.equal(result.points[2].isCurrent, true);
  assert.equal(latestProjectionBeforeChapter(result.points, 3, { characterIds: ["profile-a"] }).characters[0].sourceChapter, 1);
});

test("unresolved identity does not create a projection or silently accept a complete chapter", async () => {
  const result = await rebuildChapterTimeline({
    sources: [{ chapter: 1, paths: [], hash: "one", status: "draft", text: "Twin" }],
    resolveCharacter: () => null,
    projectChapter: async () => ({
      characters: { Twin: { location: "hall" } },
      relevantCharacters: [{ name: "Twin", location: "hall", relevance: "appears", evidence: [{ sourceRef: "chapter-1" }] }],
    }),
  });
  assert.deepEqual(result.points[0].projections, []);
  assert.deepEqual(result.points[0].unresolvedCharacters, ["Twin"]);
  assert.equal(result.points[0].projectionStatus, "failed");
});

test("new manuscript moves Active immediately and leaves world state missing until post-chapter sync", () => {
  const old = createChapterTimelinePoint({ chapter: 1, sourceStatus: "ready", sourceFiles: ["manuscript/ready/Chuong-1.md"], updatedAt: "2026-10-11T10:00:00Z" });
  const result = reconcileChapterTimeline({
    existingPoints: [old],
    sources: [
      { chapter: 1, status: "ready", path: "manuscript/ready/Chuong-1.md", modifiedAt: "2026-10-11T09:00:00Z" },
      { chapter: 2, status: "raw", path: "manuscript/raw/Chuong-2.md", modifiedAt: "2026-10-12T09:00:00Z" },
    ],
    cards: new Map([[3, { title: "Planned third chapter" }]]),
  });
  assert.equal(result.latestChapter, 2);
  assert.equal(result.points.find((point) => point.chapter === 2).isCurrent, true);
  assert.equal(result.points.find((point) => point.chapter === 2).projectionStatus, "missing");
  assert.deepEqual(result.points.find((point) => point.chapter === 2).projections, []);
  assert.equal(result.points.find((point) => point.chapter === 3).isCurrent, false);
  assert.equal(result.stale, true);
});

test("editing an earlier manuscript makes later projections stale before a new sync", () => {
  const existingPoints = [1, 2, 3].map((chapter) => createChapterTimelinePoint({
    chapter, sourceStatus: "draft", sourceFiles: [`manuscript/drafts/Chuong-${chapter}.md`],
    projectionStatus: "current", projections: [{ id: `chapter-${chapter}::A`, characterId: "A", stale: false }],
    updatedAt: "2026-10-11T10:00:00Z",
  }));
  const result = reconcileChapterTimeline({
    existingPoints,
    sources: [1, 2, 3].map((chapter) => ({
      chapter, status: "draft", path: `manuscript/drafts/Chuong-${chapter}.md`,
      modifiedAt: chapter === 2 ? "2026-10-12T10:00:00Z" : "2026-10-11T09:00:00Z",
    })),
  });
  assert.equal(result.points[0].projectionStatus, "current");
  assert.deepEqual(result.points.slice(1).map((point) => point.projectionStatus), ["stale", "stale"]);
  assert.equal(result.points[2].projections[0].stale, true);
});

test("deleting a character source invalidates its chapter projection link", () => {
  const old = createChapterTimelinePoint({
    chapter: 1, sourceStatus: "draft", sourceFiles: ["manuscript/drafts/Chuong-1.md"],
    projectionStatus: "current", updatedAt: "2026-10-11T10:00:00Z",
    projections: [{ id: "chapter-0001::A", characterId: "A", characterSourcePath: "characters/a.md", stale: false }],
  });
  const result = reconcileChapterTimeline({
    existingPoints: [old], profilePaths: new Set(),
    sources: [{ chapter: 1, status: "draft", path: "manuscript/drafts/Chuong-1.md", modifiedAt: "2026-10-11T09:00:00Z" }],
  });
  assert.equal(result.points[0].projectionStatus, "failed");
  assert.equal(result.points[0].projections[0].stale, true);
});

test("narrative history snapshots expose only the derived per-character state projection", () => {
  const state = chapterPointFromNarrativeSnapshot({ bundle: { currentState: { characters: { A: { location: "B" } } } } });
  assert.deepEqual(state, { A: { location: "B" } });
  assert.equal(chapterPointFromNarrativeSnapshot({ bundle: { currentState: { characters: [] } } }), null);
});

test("timeline backfill adds missing chapters once and carries state to the newest active point", async () => {
  const sources = [1, 2, 3].map((chapter) => ({
    chapter,
    paths: [`manuscript/ready/Chuong-${chapter}.md`],
    hash: `hash-${chapter}`,
    status: "ready",
    text: `Chapter ${chapter}`,
  }));
  const existingPoints = [createChapterTimelinePoint({
    chapter: 1,
    sourceHash: "hash-1",
    projectionStatus: "current",
    characters: { "Lạc Tam Sơn": { cultivation: "Cảm Khí", location: "ngoại viện" } },
  })];
  const projected = [];
  const result = await rebuildChapterTimeline({
    sources,
    cards: new Map([[2, { title: "Gặp quản sự", outlineNodeIds: ["arc-a"] }]]),
    existingPoints,
    projectChapter: async ({ chapter, previous }) => {
      projected.push(chapter.chapter);
      if (chapter.chapter === 2) {
        return {
          summary: "Lạc Tam Sơn vào phòng đối kinh.",
          characters: { ...previous, "Lạc Tam Sơn": { ...previous["Lạc Tam Sơn"], location: "phòng đối kinh" } },
        };
      }
      return {
        summary: "Lạc Tam Sơn bị thương.",
        characters: { ...previous, "Lạc Tam Sơn": { ...previous["Lạc Tam Sơn"], condition: "bị thương" } },
      };
    },
    updatedAt: () => "2026-09-13T00:00:00.000Z",
  });

  assert.deepEqual(projected, [2, 3]);
  assert.equal(result.updated, 2);
  assert.deepEqual(result.points.map((point) => point.chapter), [1, 2, 3]);
  assert.equal(result.points[1].outlineNodeIds[0], "arc-a");
  assert.equal(result.points[2].characters[0].location, "phòng đối kinh");
  assert.equal(result.points[2].characters[0].condition, "bị thương");
  assert.equal(result.points.filter((point) => point.isCurrent).length, 1);
  assert.equal(result.points[2].isCurrent, true);
});

test("chapter list placeholders inherit the nearest written state without becoming active", async () => {
  const result = await rebuildChapterTimeline({
    sources: [
      { chapter: 1, paths: ["manuscript/ready/Chuong-1.md"], hash: "one", status: "ready", text: "one" },
      { chapter: 3, paths: ["manuscript/drafts/Chuong-3.md"], hash: "three", status: "draft", text: "three" },
    ],
    cards: new Map([
      [1, { title: "Khởi đầu", outlineNodeIds: ["arc-a"] }],
      [2, { title: "Hành trình", outlineNodeIds: ["arc-a"] }],
      [3, { title: "Đối đầu", outlineNodeIds: ["arc-b"] }],
      [4, { title: "Hậu chiến", outlineNodeIds: ["arc-b"] }],
    ]),
    existingPoints: [createChapterTimelinePoint({
      chapter: 1,
      sourceHash: "one",
      projectionStatus: "current",
      characters: { A: { cultivation: "Trúc Cơ", location: "ngoại viện" } },
    })],
    projectChapter: async ({ previous }) => ({
      characters: { ...previous, A: { ...previous.A, location: "chiến trường" } },
      summary: "A đến chiến trường.",
    }),
  });

  assert.deepEqual(result.points.map((point) => point.chapter), [1, 2, 3, 4]);
  assert.equal(result.latestChapter, 3);
  assert.equal(result.points[1].sourceStatus, "planned");
  assert.equal(result.points[1].derivedFrom, "carried-forward");
  assert.equal(result.points[1].characters[0].location, "ngoại viện");
  assert.equal(result.points[2].isCurrent, true);
  assert.equal(result.points[3].isCurrent, false);
  assert.equal(result.points[3].characters[0].location, "chiến trường");
});

test("an outline can have planned timeline points before any chapter is written", async () => {
  const result = await rebuildChapterTimeline({
    sources: [],
    cards: new Map([
      [1, { title: "Mở đầu", outlineNodeIds: ["arc-a"] }],
      [2, { title: "Biến cố", outlineNodeIds: ["arc-a"] }],
    ]),
    projectChapter: async () => assert.fail("Planned chapters must not call the model projector"),
  });

  assert.equal(result.latestChapter, 0);
  assert.deepEqual(result.points.map((point) => point.sourceStatus), ["planned", "planned"]);
  assert.equal(result.points.some((point) => point.isCurrent), false);
  assert.equal(chapterTimelineMatchesChapterList(result.points, new Map([
    [1, { title: "Mở đầu", outlineNodeIds: ["arc-a"] }],
    [2, { title: "Biến cố", outlineNodeIds: ["arc-a"] }],
  ])), true);
});

test("a changed chapter rebuilds later projections while unchanged earlier chapters are reused", async () => {
  const sources = [1, 2, 3].map((chapter) => ({ chapter, paths: [], hash: chapter === 2 ? "new-2" : `hash-${chapter}`, status: "draft", text: "" }));
  const existingPoints = [
    createChapterTimelinePoint({ chapter: 1, sourceHash: "hash-1", projectionStatus: "current", characters: { A: { cultivation: "Cảm Khí" } } }),
    createChapterTimelinePoint({ chapter: 2, sourceHash: "old-2", characters: { A: { cultivation: "Trúc Cơ" } } }),
    createChapterTimelinePoint({ chapter: 3, sourceHash: "hash-3", characters: { A: { location: "cũ" } } }),
  ];
  const projected = [];
  const result = await rebuildChapterTimeline({
    sources,
    existingPoints,
    projectChapter: async ({ chapter, previous }) => {
      projected.push(chapter.chapter);
      return {
        characters: chapter.chapter === 2
          ? { ...previous, A: { ...previous.A, cultivation: "Kim Đan" } }
          : { ...previous, A: { ...previous.A, location: "mới" } },
      };
    },
  });

  assert.deepEqual(projected, [2, 3]);
  assert.equal(result.points[0].characters[0].cultivation, "Cảm Khí");
  assert.equal(result.points[2].characters[0].cultivation, "Kim Đan");
  assert.equal(result.points[2].characters[0].location, "mới");
});

test("backfilled settled snapshots avoid model projection and retain snapshot provenance", async () => {
  const source = { chapter: 4, paths: ["manuscript/ready/Chuong-4.md"], hash: "hash-4", status: "ready", text: "" };
  const result = await rebuildChapterTimeline({
    sources: [source],
    historyForChapter: async () => ({
      bundle: {
        currentState: { characters: { A: { cultivation: "Hóa Thần", location: "Thiên Uyên" } } },
        summaries: { rows: [{ chapter: 4, summary: "A đến Thiên Uyên." }] },
      },
    }),
    projectChapter: async () => assert.fail("A valid settled snapshot should not call the AI projector"),
  });

  assert.equal(result.updated, 0);
  assert.equal(result.points[0].derivedFrom, "settled-narrative-snapshot");
  assert.equal(result.points[0].summary, "A đến Thiên Uyên.");
  assert.equal(result.points[0].characters[0].cultivation, "Hóa Thần");
});

test("settled cumulative snapshot still needs chapter relevance before creating nodes", async () => {
  const result = await rebuildChapterTimeline({
    sources: [{ chapter: 2, paths: ["manuscript/ready/Chuong-2.md"], hash: "two", status: "ready", text: "B arrives" }],
    historyForChapter: async () => ({ bundle: { currentState: { characters: { A: { location: "home" }, B: { location: "road" } } } } }),
    resolveCharacter: (name) => ({ A: "profile-a", B: "profile-b" })[name] ?? null,
    projectChapter: async () => assert.fail("Snapshot state should remain authoritative"),
    projectSnapshot: async () => ({ relevantCharacters: [{ name: "B", relevance: "appears", evidence: [{ sourceRef: "chapter-2", excerptOrRange: "B arrives" }] }] }),
  });
  assert.deepEqual(result.points[0].projections.map((row) => row.characterId), ["profile-b"]);
  assert.equal(result.points[0].projections[0].stateAfterChapter.location, "road");
  assert.equal(result.points[0].projectionStatus, "current");
  assert.equal(result.points[0].derivedFrom, "settled-narrative-snapshot");
});

test("sync backfills projections for unchanged legacy cumulative points", async () => {
  const old = createChapterTimelinePoint({ chapter: 1, sourceHash: "same", characters: { A: { location: "home" }, B: { location: "road" } } });
  const result = await rebuildChapterTimeline({
    sources: [{ chapter: 1, paths: ["manuscript/drafts/Chuong-1.md"], hash: "same", status: "draft", text: "B arrives" }],
    existingPoints: [old],
    resolveCharacter: (name) => ({ A: "profile-a", B: "profile-b" })[name] ?? null,
    projectChapter: async ({ previous }) => ({
      characters: previous,
      relevantCharacters: [{ name: "B", relevance: "appears", evidence: [{ sourceRef: "chapter-1", excerptOrRange: "B arrives" }] }],
    }),
  });
  assert.deepEqual(result.points[0].projections.map((row) => row.characterId), ["profile-b"]);
  assert.equal(result.points[0].projectionStatus, "current");
  assert.equal(result.updated, 1);
});

test("AI continuity context rejects a missing or stale World State between a projection and the next chapter", () => {
  const points = [
    createChapterTimelinePoint({ chapter: 1, projectionStatus: "current", projections: [{ id: "A@1", characterId: "A", name: "A", stateAfterChapter: { location: "home" } }] }),
    createChapterTimelinePoint({ chapter: 2, projectionStatus: "missing" }),
  ];
  assert.equal(latestProjectionBeforeChapter(points, 3, { requireFresh: true }), null);
  assert.equal(latestProjectionBeforeChapter(points, 3)?.characters[0].sourceChapter, 1);
});

test("activity from an earlier chapter is unknown when the new chapter gives no activity evidence", async () => {
  const result = await rebuildChapterTimeline({
    sources: [
      { chapter: 1, hash: "one", paths: [], status: "draft", text: "A works" },
      { chapter: 2, hash: "two", paths: [], status: "draft", text: "A appears" },
    ],
    resolveCharacter: () => "profile-a",
    projectChapter: async ({ chapter, previous }) => ({
      characters: mergeCharacterState(previous, [{ name: "A", ...(chapter.chapter === 1 ? { currentActivity: "working" } : { location: "hall" }) }]),
      relevantCharacters: [{ name: "A", relevance: "appears", evidence: [{ sourceRef: `chapter-${chapter.chapter}` }], ...(chapter.chapter === 1 ? { currentActivity: "working" } : {}) }],
    }),
  });
  assert.equal(result.points[0].projections[0].stateAfterChapter.currentActivity, "working");
  assert.equal(result.points[1].projections[0].stateAfterChapter.currentActivity, undefined);
  assert.equal(result.points[1].characters[0].currentActivity, undefined);
});

test("an alias keeps the same character identity and inherits known state", async () => {
  const resolveCharacter = (name) => ({ "Linh": { id: "profile-linh", canonicalName: "Linh" }, "Tiểu Linh": { id: "profile-linh", canonicalName: "Linh" } })[name] ?? null;
  const result = await rebuildChapterTimeline({
    sources: [1, 2].map((chapter) => ({ chapter, hash: `hash-${chapter}`, paths: [], status: "draft", text: `Chapter ${chapter}` })),
    resolveCharacter,
    projectChapter: async ({ chapter, previous }) => {
      const name = chapter.chapter === 1 ? "Linh" : "Tiểu Linh";
      return {
        characters: mergeCharacterState(previous, [{ name, ...(chapter.chapter === 1 ? { cultivation: "Trúc Cơ", location: "home" } : { location: "road" }) }]),
        relevantCharacters: [{ name, relevance: "appears", evidence: [{ sourceRef: `chapter-${chapter.chapter}` }] }],
      };
    },
  });
  assert.equal(result.points[0].projections[0].characterId, "profile-linh");
  assert.equal(result.points[1].projections[0].characterId, "profile-linh");
  assert.equal(result.points[1].projections[0].stateAfterChapter.cultivation, "Trúc Cơ");
  assert.equal(result.points[1].projections[0].stateAfterChapter.location, "road");
  assert.deepEqual(result.points[1].characters.map((row) => row.name), ["Linh"]);
});

test("author correction is replayed from its revision source and feeds the next chapter", async () => {
  const correctionsDocument = { schemaVersion: "1.0", revisions: [{
    chapter: 1, characterId: "profile-a", characterSourcePath: "characters/a.md", sourceHash: "one",
    revision: 1, patch: { location: "mountain" }, authorId: "author", updatedAt: "2026-10-12T00:00:00Z",
  }] };
  const result = await rebuildChapterTimeline({
    sources: [1, 2].map((chapter) => ({ chapter, hash: chapter === 1 ? "one" : "two", paths: [], status: "draft", text: `Chapter ${chapter}` })),
    correctionsDocument,
    resolveCharacter: () => ({ id: "profile-a", canonicalName: "A", sourcePath: "characters/a.md" }),
    projectChapter: async ({ chapter, previous }) => ({
      characters: mergeCharacterState(previous, [{ name: "A", ...(chapter.chapter === 1 ? { location: "home" } : { condition: "healthy" }) }]),
      relevantCharacters: [{ name: "A", relevance: "appears", evidence: [{ sourceRef: `chapter-${chapter.chapter}` }] }],
    }),
  });
  assert.equal(result.points[0].projections[0].stateAfterChapter.location, "mountain");
  assert.equal(result.points[0].projections[0].reviewStatus, "author_confirmed");
  assert.equal(result.points[1].projections[0].stateAfterChapter.location, "mountain");
  assert.equal(result.points[1].characters[0].location, "mountain");
});

test("missing author correction source keeps the corrected chapter and later chapters stale", async () => {
  const source = (chapter) => ({ chapter, hash: `hash-${chapter}`, paths: [], status: "draft", text: `Chapter ${chapter}` });
  const initial = await rebuildChapterTimeline({
    sources: [source(1), source(2)],
    resolveCharacter: () => ({ id: "profile-a", canonicalName: "A", sourcePath: "characters/a.md" }),
    projectChapter: async ({ chapter, previous }) => ({
      characters: mergeCharacterState(previous, [{ name: "A", location: `place-${chapter.chapter}` }]),
      relevantCharacters: [{ name: "A", relevance: "appears", evidence: [{ sourceRef: `chapter-${chapter.chapter}` }] }],
    }),
  });
  initial.points[0].projections[0] = { ...initial.points[0].projections[0],
    reviewStatus: "author_confirmed", correctionRevision: 1,
    stateAfterChapter: { location: "author-place" } };
  initial.points[0].characters[0].location = "author-place";
  const rebuilt = await rebuildChapterTimeline({
    sources: [source(1), source(2)], existingPoints: initial.points,
    resolveCharacter: () => ({ id: "profile-a", canonicalName: "A", sourcePath: "characters/a.md" }),
    projectChapter: async ({ chapter, previous }) => ({
      characters: mergeCharacterState(previous, [{ name: "A", location: `place-${chapter.chapter}` }]),
      relevantCharacters: [{ name: "A", relevance: "appears", evidence: [{ sourceRef: `chapter-${chapter.chapter}` }] }],
    }),
  });
  assert.deepEqual(rebuilt.points.map((point) => point.projectionStatus), ["stale", "stale"]);
  assert.deepEqual(rebuilt.points[0].unresolvedCorrections, ["A"]);
  assert.equal(rebuilt.points[1].projections[0].stale, true);
});

const A_ID = "char-tam-son";
const B_ID = "char-ngoc-giao";

function section91Points() {
  return [
    createChapterTimelinePoint({
      chapter: 1, sourceStatus: "draft", sourceHash: "hash-1", projectionStatus: "current",
      projections: [
        { id: `chapter-0001::${A_ID}`, chapterId: "chapter-0001", characterId: A_ID, characterSourcePath: "characters/tam-son.md", name: "Tam Sơn", canonicalName: "Tam Sơn", relevance: "appears", stateAfterChapter: { location: "Túy Vân Sơn", cultivation: "Hóa Thần" }, changedFields: ["location"], evidence: ["Tam Sơn đứng trước cổng."], derivedFrom: "ai-projection", reviewStatus: "derived", stale: false },
        { id: `chapter-0001::${B_ID}`, chapterId: "chapter-0001", characterId: B_ID, characterSourcePath: "characters/ngoc-giao.md", name: "Ngọc Giao", relevance: "appears", stateAfterChapter: { location: "Túy Vân Sơn" }, changedFields: ["location"], evidence: ["Cô gái bước qua cổng."], derivedFrom: "ai-projection", reviewStatus: "derived", stale: false },
      ],
    }),
    createChapterTimelinePoint({
      chapter: 2, sourceStatus: "draft", sourceHash: "hash-2", projectionStatus: "current",
      projections: [
        { id: `chapter-0002::${B_ID}`, chapterId: "chapter-0002", characterId: B_ID, characterSourcePath: "characters/ngoc-giao.md", name: "Ngọc Giao", relevance: "state_changed_off_page", stateAfterChapter: { location: "Túy Vân Sơn", condition: "bị thương" }, changedFields: ["condition"], evidence: ["Nàng ôm vết thương."], derivedFrom: "ai", reviewStatus: "derived", stale: false },
      ],
    }),
    createChapterTimelinePoint({
      chapter: 3, sourceStatus: "draft", sourceHash: "hash-3", projectionStatus: "current",
      projections: [
        { id: `chapter-0003::${A_ID}`, chapterId: "chapter-0003", characterId: A_ID, characterSourcePath: "characters/tam-son.md", name: "Tam Sơn", relevance: "appears", stateAfterChapter: { location: "Túy Vân Sơn", cultivation: "Hóa Thần" }, changedFields: [], evidence: ["Tam Sơn trở về."], derivedFrom: "settled-narrative-snapshot", reviewStatus: "derived", stale: false },
      ],
    }),
  ];
}

test("timeline points carry projectionIds from their projections (spec §4)", () => {
  const point = createChapterTimelinePoint({
    chapter: 1,
    projections: [{ id: "chapter-0001::a" }, { id: "chapter-0001::b" }],
  });
  assert.deepEqual(point.projectionIds, ["chapter-0001::a", "chapter-0001::b"]);
  assert.deepEqual(createChapterTimelinePoint({ chapter: 2 }).projectionIds, []);
});

test("projection derivation normalizes derivedFrom and string evidence", () => {
  assert.equal(normalizeProjectionDerivedFrom("ai-projection"), "ai");
  assert.equal(normalizeProjectionDerivedFrom("settled-narrative-snapshot"), "settled_narrative_snapshot");
  assert.equal(normalizeProjectionDerivedFrom("settled_narrative_snapshot"), "settled_narrative_snapshot");
  assert.equal(normalizeProjectionDerivedFrom("carried-forward"), "ai");
  assert.equal(normalizeProjectionDerivedFrom("author"), "author");
  assert.deepEqual(normalizeProjectionEvidence(["Một câu trích."], { sourceHash: "hash-1" }), [
    { sourceHash: "hash-1", excerptOrRange: "Một câu trích." },
  ]);
  assert.deepEqual(normalizeProjectionEvidence([{ sourceRef: "doc-1", excerptOrRange: "Trích." }]), [
    { sourceRef: "doc-1", excerptOrRange: "Trích." },
  ]);
});

test("§9.1: projection nodes are A@1, B@1, B@2, A@3 — no A@2", () => {
  const characterNodes = [{
    id: "SRC--characters-tam-son", kind: "character", subtype: "character",
    label: "Tam Sơn", status: "current",
    provenance: { sourceFile: "characters/tam-son.md" }, data: {},
  }];
  const once = projectTimelineProjectionNodes(section91Points(), {
    generation: { timelineGeneratedAt: "2026-11-25T00:00:00.000Z", sourceKnowledgeVersion: "kv_106" },
    characterNodes,
  });
  const twice = projectTimelineProjectionNodes(section91Points(), {
    generation: { timelineGeneratedAt: "2026-11-25T00:00:00.000Z", sourceKnowledgeVersion: "kv_106" },
    characterNodes,
  });
  assert.deepEqual(once, twice);
  const projections = once.nodes.filter((node) => node.kind === "character-projection");
  assert.equal(projections.length, 4);
  assert.deepEqual(
    projections.map((node) => `${node.data.chapter}:${node.data.characterId}`).sort(),
    ["1:char-ngoc-giao", "1:char-tam-son", "2:char-ngoc-giao", "3:char-tam-son"],
  );
  assert.equal(projections.filter((node) => node.data.chapter === 2 && node.data.characterId === A_ID).length, 0);
  for (const node of projections) {
    assert.equal(node.id, `projection:chapter-${String(node.data.chapter).padStart(4, "0")}::${node.data.characterId}`);
    assert.equal(node.kind, "character-projection");
    assert.equal(node.subtype, "chapter-character-state");
    assert.equal(node.provenance.source, "chapter-state-timeline");
    assert.ok(["ai", "settled_narrative_snapshot"].includes(node.data.derivedFrom));
    assert.equal(node.data.evidence.length, 1);
    assert.equal(typeof node.data.evidence[0].excerptOrRange, "string");
    assert.deepEqual(node.data.generation, { timelineGeneratedAt: "2026-11-25T00:00:00.000Z", sourceKnowledgeVersion: "kv_106" });
  }
  assert.deepEqual(
    once.edges.filter((edge) => edge.kind === "projection_at_chapter").map((edge) => [edge.from, edge.to]).sort(),
    [
      ["projection:chapter-0001::char-ngoc-giao", "CHAPTER-0001"],
      ["projection:chapter-0001::char-tam-son", "CHAPTER-0001"],
      ["projection:chapter-0002::char-ngoc-giao", "CHAPTER-0002"],
      ["projection:chapter-0003::char-tam-son", "CHAPTER-0003"],
    ],
  );
  assert.deepEqual(
    once.edges.filter((edge) => edge.kind === "projection_of_character").map((edge) => [edge.from, edge.to]).sort(),
    [
      ["projection:chapter-0001::char-tam-son", "SRC--characters-tam-son"],
      ["projection:chapter-0003::char-tam-son", "SRC--characters-tam-son"],
    ],
  );
  // B has no character node in the graph, so her projections are broken
  // links with only the chapter edge — never a link to a phantom profile
  // (spec §5, "never wrong-link"); the same rule holds in the Cloud server
  // helper and the web overlay, so all three derivations agree.
  assert.deepEqual(
    once.nodes.filter((node) => node.kind === "character").map((node) => node.id),
    [],
  );
  for (const node of projections.filter((row) => row.data.characterId === B_ID)) {
    assert.equal(node.status, "broken-link");
  }
  // The fixture points are drafts (unsettled prose), so the resolvable
  // projections are PROVISIONAL — the Local draft/ready equivalent of the
  // Cloud RAW/EDIT rule.
  for (const node of projections.filter((row) => row.data.characterId === A_ID)) {
    assert.equal(node.status, "PROVISIONAL");
  }
});

test("planned points and projections without identity are skipped", () => {
  const points = [
    createChapterTimelinePoint({
      chapter: 4, sourceStatus: "planned", projectionStatus: "missing",
      projections: [{ id: `chapter-0004::${A_ID}`, characterId: A_ID, name: "Tam Sơn", evidence: ["x"] }],
    }),
    createChapterTimelinePoint({
      chapter: 5, sourceStatus: "draft", projectionStatus: "current",
      projections: [{ name: "Nameless", evidence: ["x"] }],
    }),
  ];
  assert.deepEqual(projectTimelineProjectionNodes(points), { nodes: [], edges: [] });
});

test("stale points produce stale nodes", () => {
  const points = section91Points();
  points[1].projectionStatus = "stale";
  points[1].projections = points[1].projections.map((projection) => ({ ...projection, stale: true }));
  const { nodes } = projectTimelineProjectionNodes(points);
  const bAt2 = nodes.find((node) => node.id === `projection:chapter-0002::${B_ID}`);
  assert.equal(bAt2.status, "stale");
  assert.equal(bAt2.data.stale, true);
});

test("§9.1 lookup: latest projection of A before chapter 2 is A@1, and lookup creates nothing", () => {
  const { nodes, edges } = projectTimelineProjectionNodes(section91Points());
  const nodeCount = nodes.length;
  const edgeCount = edges.length;
  const latestA = latestProjectionNodesBeforeChapter(nodes, 2, { characterIds: [A_ID] });
  assert.equal(latestA.length, 1);
  assert.equal(latestA[0].sourceChapter, 1);
  assert.equal(latestA[0].characterId, A_ID);
  assert.equal(latestA[0].nodeId, `projection:chapter-0001::${A_ID}`);
  const latestB = latestProjectionNodesBeforeChapter(nodes, 3, { characterIds: [B_ID] });
  assert.equal(latestB[0].sourceChapter, 2);
  const latestAAt4 = latestProjectionNodesBeforeChapter(nodes, 4, { characterIds: [A_ID] });
  assert.equal(latestAAt4[0].sourceChapter, 3);
  assert.equal(nodes.length, nodeCount);
  assert.equal(edges.length, edgeCount);
});

test("node lookup skips stale nodes", () => {
  const { nodes } = projectTimelineProjectionNodes(section91Points());
  const staleNodes = nodes.map((node) =>
    node.id === `projection:chapter-0003::${A_ID}` ? { ...node, status: "stale", data: { ...node.data, stale: true } } : node);
  const latestA = latestProjectionNodesBeforeChapter(staleNodes, 4, { characterIds: [A_ID] });
  assert.equal(latestA[0].sourceChapter, 1);
});
