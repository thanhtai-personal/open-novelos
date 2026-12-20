// Spec ACTIVE_TIMELINE_CHARACTER_PROJECTION_CORE_VALUE.md §4/§9 — parity of the
// three Character Projection derivations over ONE shared fixture:
//   Local engine  novelos/engine/lib/chapter-state-timeline.mjs
//   Cloud server  novelos/server/src/modules/story-workflow/story-world-state-projection.util.ts
//   Web overlay   novelos/web/src/modules/studio/domain/chapter-projection-graph.ts
//
// Run (from the repo root, after npm install so @novelos/root resolves):
//   node novelos/scripts/parity/test-character-projection-graph-contract.mjs
//
// The fixture is synthetic on purpose: the derivation contract must hold for
// any checkpoint, not only for one project's live data. It covers §9.1
// (ch1 A,B; ch2 B; ch3 A — and NO A@2), a planned point (skipped by all
// three), and a Cloud-native profile with no sourcePath (id form
// <chapterDocumentId>::<characterId>, spec AT-09).
//
// Known per-runtime differences, asserted explicitly below (not silently
// papered over):
//   - projection_at_chapter lands on the runtime's own chapter node form:
//     Local/Web CHAPTER-NNNN, Cloud chapter:<chapterDocumentId>.
//   - projection_of_character lands on the runtime's own character node:
//     Local resolves to the existing character node id (SRC--...); Cloud/Web
//     link to profile:<characterId>.
//   - edge ids differ per runtime (Local edges carry no id at all); only
//     kind/from/to are compared.
//   - the web overlay has no lookup function; lookup parity is Local vs
//     Cloud only.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));

// .ts transform (same mode as scripts/parity/studio-typescript-loader.mjs) +
// '@/' alias + stubs for the Cloud util's server value-imports (see
// server-projection-stubs.mjs). The derivation under test never calls the
// stubbed functions; they exist only so the util module links.
const stubPath = path.join(appRoot, 'scripts', 'parity', 'server-projection-stubs.mjs');
const STUBBED_SERVER_MODULES = new Set([
  '@server/root/modules/story-workflow/ai-world-state.policy',
  '@server/root/modules/story-workflow/story-context-content.util',
  '@server/root/modules/story-workflow/story-content-visibility.util',
  '@server/root/modules/story-workflow/story-error.util',
]);
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (STUBBED_SERVER_MODULES.has(specifier)) {
      return { url: pathToFileURL(stubPath).href, shortCircuit: true };
    }
    if (specifier.startsWith('@/')) {
      const target = path.join(appRoot, 'web', 'src', specifier.slice(2));
      const resolved = ['', '.ts', '.mjs'].map((extension) => target + extension)
        .find((file) => fs.existsSync(file));
      if (!resolved) throw new Error(`Cannot resolve ${specifier}`);
      return { url: pathToFileURL(resolved).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.ts') && url.startsWith(pathToFileURL(appRoot).href)) {
      const source = stripTypeScriptTypes(fs.readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform', sourceUrl: url });
      return { format: 'module', source, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const { projectTimelineProjectionNodes: localProject, latestProjectionNodesBeforeChapter: localLatest } =
  await import('../../engine/lib/chapter-state-timeline.mjs');
const { projectChapterTimelineGraph } =
  await import('../../web/src/modules/studio/domain/chapter-projection-graph.ts');
const { projectTimelineProjectionNodes: cloudProject, latestProjectionNodesBeforeChapter: cloudLatest } =
  await import('../../server/src/modules/story-workflow/story-world-state-projection.util.ts');

const sha12 = (value) => createHash('sha256').update(value).digest('hex').slice(0, 12);
const generation = { timelineGeneratedAt: '2026-11-25T00:00:00.000Z', sourceKnowledgeVersion: 106 };

const A_ID = 'profile-a';
const B_ID = 'profile-b';
const C_ID = 'profile-c';

function projection(row) {
  return { reviewStatus: 'derived', stale: false, ...row };
}

const points = [
  { chapter: 1, chapterId: 'chapter-document-1', chapterVersionId: 'version-1', sourceHash: 'hash-1',
    title: 'Chương 1', sourceStatus: 'approved', projectionStatus: 'current',
    projections: [
      projection({ id: `chapter-0001::${sha12('characters/a.md')}`, chapterId: 'chapter-document-1',
        chapterVersionId: 'version-1', characterId: A_ID, characterSourcePath: 'characters/a.md',
        name: 'A', relevance: 'appears',
        stateAfterChapter: { location: 'Túy Vân Sơn', cultivation: 'Hóa Thần' }, changedFields: ['location'],
        evidence: [{ sourceRef: 'chapter-0001.md', excerptOrRange: 'A đứng trước cổng.' }],
        derivedFrom: 'ai-projection' }),
      projection({ id: `chapter-0001::${sha12('characters/b.md')}`, chapterId: 'chapter-document-1',
        chapterVersionId: 'version-1', characterId: B_ID, characterSourcePath: 'characters/b.md',
        name: 'B', relevance: 'appears',
        stateAfterChapter: { location: 'Túy Vân Sơn' }, changedFields: ['location'],
        evidence: [{ sourceRef: 'chapter-0001.md', excerptOrRange: 'B cúi đầu.' }],
        derivedFrom: 'ai-projection' }),
      // Cloud-native profile: no sourcePath, id form <chapterDocumentId>::<characterId>.
      projection({ id: 'chapter-document-1::profile-c', chapterId: 'chapter-document-1',
        chapterVersionId: 'version-1', characterId: C_ID,
        name: 'C', relevance: 'appears',
        stateAfterChapter: { location: 'Túy Vân Sơn' }, changedFields: ['location'],
        evidence: [{ sourceRef: 'chapter-0001.md', excerptOrRange: 'C thoáng qua.' }],
        derivedFrom: 'ai' }),
    ] },
  { chapter: 2, chapterId: 'chapter-document-2', chapterVersionId: 'version-2', sourceHash: 'hash-2',
    title: 'Chương 2', sourceStatus: 'approved', projectionStatus: 'current',
    projections: [
      projection({ id: `chapter-0002::${sha12('characters/b.md')}`, chapterId: 'chapter-document-2',
        chapterVersionId: 'version-2', characterId: B_ID, characterSourcePath: 'characters/b.md',
        name: 'B', relevance: 'state_changed_off_page',
        stateAfterChapter: { location: 'Túy Vân Sơn', condition: 'bị thương' }, changedFields: ['condition'],
        evidence: [{ sourceRef: 'chapter-0002.md', excerptOrRange: 'B ôm vết thương.' }],
        derivedFrom: 'ai' }),
    ] },
  { chapter: 3, chapterId: 'chapter-document-3', chapterVersionId: 'version-3', sourceHash: 'hash-3',
    title: 'Chương 3', sourceStatus: 'approved', projectionStatus: 'current',
    projections: [
      projection({ id: `chapter-0003::${sha12('characters/a.md')}`, chapterId: 'chapter-document-3',
        chapterVersionId: 'version-3', characterId: A_ID, characterSourcePath: 'characters/a.md',
        name: 'A', relevance: 'appears',
        stateAfterChapter: { location: 'Túy Vân Sơn', cultivation: 'Hóa Thần' }, changedFields: [],
        evidence: [{ sourceRef: 'chapter-0003.md', excerptOrRange: 'A trở về.' }],
        derivedFrom: 'settled-narrative-snapshot' }),
    ] },
  // Planned point: skipped by all three derivations.
  { chapter: 4, chapterId: 'chapter-document-4', chapterVersionId: 'version-4', sourceHash: 'hash-4',
    title: 'Chương 4', sourceStatus: 'planned', projectionStatus: 'missing',
    projections: [
      projection({ id: `chapter-0004::${sha12('characters/a.md')}`, chapterId: 'chapter-document-4',
        chapterVersionId: 'version-4', characterId: A_ID, characterSourcePath: 'characters/a.md',
        name: 'A', relevance: 'appears', stateAfterChapter: {}, changedFields: [],
        evidence: [{ sourceRef: 'chapter-0004.md', excerptOrRange: 'A chưa xuất hiện.' }],
        derivedFrom: 'ai' }),
    ] },
];

const localCharacterNodes = [
  { id: 'SRC--characters-a', kind: 'character', provenance: { sourceFile: 'characters/a.md' }, data: { profileId: A_ID } },
  { id: 'SRC--characters-b', kind: 'character', provenance: { sourceFile: 'characters/b.md' }, data: { profileId: B_ID } },
];
const cloudProfiles = [
  { id: A_ID, sourceRef: 'characters/a.md' },
  { id: B_ID, sourceRef: 'characters/b.md' },
];
const webProfiles = [
  { id: A_ID, label: 'A', sourcePath: 'characters/a.md' },
  { id: B_ID, label: 'B', sourcePath: 'characters/b.md' },
];

const local = localProject(points, { generation, characterNodes: localCharacterNodes });
const cloud = cloudProject(points, { generation, profiles: cloudProfiles });
const web = projectChapterTimelineGraph(
  { nodes: [], edges: [], counts: {}, linkedLists: {} },
  points, webProfiles, generation,
);

const expectedNodeIds = [
  `projection:chapter-0001::${sha12('characters/a.md')}`,
  `projection:chapter-0001::${sha12('characters/b.md')}`,
  'projection:chapter-document-1::profile-c',
  `projection:chapter-0002::${sha12('characters/b.md')}`,
  `projection:chapter-0003::${sha12('characters/a.md')}`,
].sort();

function projectionNodes(result) {
  return result.nodes.filter((node) => node.kind === 'character-projection');
}

// §9.1: same five nodes everywhere — A@1, B@1, C@1, B@2, A@3; no A@2, no ch4.
for (const [name, result] of [['Local', local], ['Cloud', cloud], ['Web', web]]) {
  const nodes = projectionNodes(result);
  assert.equal(nodes.length, 5, `${name}: expected 5 projection nodes`);
  assert.deepEqual(nodes.map((node) => node.id).sort(), expectedNodeIds, `${name}: node ids`);
  assert.equal(nodes.some((node) => node.data.chapter === 4), false, `${name}: planned point must not produce a node`);
  assert.equal(
    nodes.filter((node) => node.data.chapter === 2 && node.data.characterId === A_ID).length,
    0, `${name}: no A@2`,
  );
}

// §4 payload: the full node object is identical across all three derivations.
const byId = (result) => new Map(projectionNodes(result).map((node) => [node.id, node]));
const localById = byId(local);
const cloudById = byId(cloud);
const webById = byId(web);
for (const id of expectedNodeIds) {
  assert.deepEqual(cloudById.get(id), localById.get(id), `Cloud vs Local node ${id}`);
  assert.deepEqual(webById.get(id), localById.get(id), `Web vs Local node ${id}`);
}
// Spot-check the contract fields on one node, so a future drift that keeps
// the three derivations in lockstep but breaks §4 still fails here.
const aAt1 = localById.get(`projection:chapter-0001::${sha12('characters/a.md')}`);
assert.equal(aAt1.kind, 'character-projection');
assert.equal(aAt1.subtype, 'chapter-character-state');
assert.equal(aAt1.label, 'A');
assert.equal(aAt1.status, 'current');
assert.deepEqual(aAt1.provenance, {
  source: 'chapter-state-timeline', chapterId: 'chapter-document-1',
  characterId: A_ID, sourceFile: 'characters/a.md',
});
assert.deepEqual(aAt1.data, {
  chapter: 1, characterId: A_ID, chapterId: 'chapter-document-1',
  chapterVersionId: 'version-1', sourceHash: 'hash-1', relevance: 'appears',
  stateAfterChapter: { location: 'Túy Vân Sơn', cultivation: 'Hóa Thần' },
  changedFields: ['location'],
  evidence: [{ sourceRef: 'chapter-0001.md', sourceHash: 'hash-1', excerptOrRange: 'A đứng trước cổng.' }],
  derivedFrom: 'ai', reviewStatus: 'derived', stale: false, generation,
});
// The Cloud-native profile resolves to no character node anywhere.
const cAt1 = localById.get('projection:chapter-document-1::profile-c');
assert.equal(cAt1.status, 'broken-link');
assert.equal(cAt1.data.chapterId, 'chapter-document-1');

// Edges: kind/from/to agree; `to` follows the runtime's own chapter/character
// node form (see header).
function edgePairs(result, kind) {
  return result.edges.filter((edge) => edge.kind === kind)
    .map((edge) => [edge.from, edge.to]).sort();
}
for (const [name, result, chapterTo] of [
  ['Local', local, (chapter) => `CHAPTER-${String(chapter).padStart(4, '0')}`],
  ['Cloud', cloud, (chapter) => `chapter:chapter-document-${chapter}`],
  ['Web', web, (chapter) => `CHAPTER-${String(chapter).padStart(4, '0')}`],
]) {
  assert.deepEqual(edgePairs(result, 'projection_at_chapter'), [
    [`projection:chapter-0001::${sha12('characters/a.md')}`, chapterTo(1)],
    [`projection:chapter-0001::${sha12('characters/b.md')}`, chapterTo(1)],
    ['projection:chapter-document-1::profile-c', chapterTo(1)],
    [`projection:chapter-0002::${sha12('characters/b.md')}`, chapterTo(2)],
    [`projection:chapter-0003::${sha12('characters/a.md')}`, chapterTo(3)],
  ].sort(), `${name}: projection_at_chapter`);
}
const characterTo = {
  Local: (id) => (id === A_ID ? 'SRC--characters-a' : 'SRC--characters-b'),
  Cloud: (id) => `profile:${id}`,
  Web: (id) => `profile:${id}`,
};
for (const [name, result] of [['Local', local], ['Cloud', cloud], ['Web', web]]) {
  assert.deepEqual(edgePairs(result, 'projection_of_character'), [
    [`projection:chapter-0001::${sha12('characters/a.md')}`, characterTo[name](A_ID)],
    [`projection:chapter-0001::${sha12('characters/b.md')}`, characterTo[name](B_ID)],
    [`projection:chapter-0002::${sha12('characters/b.md')}`, characterTo[name](B_ID)],
    [`projection:chapter-0003::${sha12('characters/a.md')}`, characterTo[name](A_ID)],
  ].sort(), `${name}: projection_of_character (C has no character edge)`);
}

// Web overlay counts the projection layer.
assert.equal(web.counts.projectionNodes, 5);

// §9.1 lookup parity (Local vs Cloud): A before ch2 is A@1, and the lookup
// creates nothing.
const localBefore2 = localLatest(local.nodes, 2, { characterIds: [A_ID] });
const cloudBefore2 = cloudLatest(cloud.nodes, 2, { characterIds: [A_ID] });
assert.equal(localBefore2.length, 1);
assert.deepEqual(cloudBefore2, localBefore2);
assert.equal(localBefore2[0].sourceChapter, 1);
assert.equal(localBefore2[0].nodeId, `projection:chapter-0001::${sha12('characters/a.md')}`);
const localBefore3B = localLatest(local.nodes, 3, { characterIds: [B_ID] });
assert.equal(localBefore3B[0].sourceChapter, 2);
assert.deepEqual(cloudLatest(cloud.nodes, 3, { characterIds: [B_ID] }), localBefore3B);
assert.equal(projectionNodes(local).length, 5, 'lookup must not create nodes');

// Idempotency: deriving twice yields the same nodes (web: overlaying the
// overlaid graph is a no-op for projection nodes).
assert.deepEqual(
  projectionNodes(localProject(points, { generation, characterNodes: localCharacterNodes })).map((node) => node.id).sort(),
  expectedNodeIds,
);
assert.deepEqual(
  projectionNodes(cloudProject(points, { generation, profiles: cloudProfiles })).map((node) => node.id).sort(),
  expectedNodeIds,
);
const webAgain = projectChapterTimelineGraph(web, points, webProfiles, generation);
assert.deepEqual(
  projectionNodes(webAgain).map((node) => node.id).sort(),
  expectedNodeIds,
);
// No duplicate chapter nodes on re-run (the planned ch4 point still gets its
// chapter node, as on the first run — it just carries no projections).
assert.deepEqual(
  webAgain.nodes.filter((node) => node.kind === 'chapter').map((node) => node.id).sort(),
  web.nodes.filter((node) => node.kind === 'chapter').map((node) => node.id).sort(),
);

console.log(JSON.stringify({
  ok: true,
  contract: 'character-projection-graph',
  projectionNodes: 5,
  derivations: ['local', 'cloud', 'web'],
  lookupParity: 'local==cloud',
}, null, 2));
