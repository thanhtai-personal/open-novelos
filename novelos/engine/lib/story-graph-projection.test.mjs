import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStoryGraphProjection } from './story-graph-runtime.mjs';

const A_ID = 'char-tam-son';
const B_ID = 'char-ngoc-giao';

function section91Points() {
  return [
    {
      chapter: 1, title: 'Chương 1', sourceStatus: 'draft', sourceHash: 'hash-1',
      projectionStatus: 'current',
      projections: [
        { id: `chapter-0001::${A_ID}`, chapterId: 'chapter-0001', characterId: A_ID, characterSourcePath: 'characters/tam-son.md', name: 'Tam Sơn', relevance: 'appears', stateAfterChapter: { location: 'Túy Vân Sơn', cultivation: 'Hóa Thần' }, changedFields: ['location'], evidence: ['Tam Sơn đứng trước cổng.'], derivedFrom: 'ai-projection', reviewStatus: 'derived', stale: false },
        { id: `chapter-0001::${B_ID}`, chapterId: 'chapter-0001', characterId: B_ID, characterSourcePath: 'characters/ngoc-giao.md', name: 'Ngọc Giao', relevance: 'appears', stateAfterChapter: { location: 'Túy Vân Sơn' }, changedFields: ['location'], evidence: ['Cô gái bước qua cổng.'], derivedFrom: 'ai-projection', reviewStatus: 'derived', stale: false },
      ],
    },
    {
      chapter: 2, title: 'Chương 2', sourceStatus: 'draft', sourceHash: 'hash-2',
      projectionStatus: 'current',
      projections: [
        { id: `chapter-0002::${B_ID}`, chapterId: 'chapter-0002', characterId: B_ID, characterSourcePath: 'characters/ngoc-giao.md', name: 'Ngọc Giao', relevance: 'state_changed_off_page', stateAfterChapter: { location: 'Túy Vân Sơn', condition: 'bị thương' }, changedFields: ['condition'], evidence: ['Nàng ôm vết thương.'], derivedFrom: 'ai', reviewStatus: 'derived', stale: false },
      ],
    },
    {
      chapter: 3, title: 'Chương 3', sourceStatus: 'draft', sourceHash: 'hash-3',
      projectionStatus: 'current',
      projections: [
        { id: `chapter-0003::${A_ID}`, chapterId: 'chapter-0003', characterId: A_ID, characterSourcePath: 'characters/tam-son.md', name: 'Tam Sơn', relevance: 'appears', stateAfterChapter: { location: 'Túy Vân Sơn', cultivation: 'Hóa Thần' }, changedFields: [], evidence: ['Tam Sơn trở về.'], derivedFrom: 'settled-narrative-snapshot', reviewStatus: 'derived', stale: false },
      ],
    },
  ];
}

const analyses = [
  { path: 'characters/tam-son.md', status: 'current' },
];

const generation = { timelineGeneratedAt: '2026-11-25T00:00:00.000Z', sourceKnowledgeVersion: 'kv_106' };

test('§9.1: graph carries projection nodes A@1, B@1, B@2, A@3 — no A@2', async () => {
  const graph = await buildStoryGraphProjection({ analyses, timelinePoints: section91Points(), timelineGeneration: generation });
  const projections = graph.nodes.filter((node) => node.kind === 'character-projection');
  assert.equal(projections.length, 4);
  assert.equal(graph.counts.projectionNodes, 4);
  assert.deepEqual(
    projections.map((node) => `${node.data.chapter}:${node.data.characterId}`).sort(),
    ['1:char-ngoc-giao', '1:char-tam-son', '2:char-ngoc-giao', '3:char-tam-son'],
  );
  assert.equal(projections.filter((node) => node.data.chapter === 2 && node.data.characterId === A_ID).length, 0);
  for (const node of projections) {
    assert.equal(node.provenance.source, 'chapter-state-timeline');
    assert.deepEqual(node.data.generation, generation);
    assert.equal(node.data.evidence.length, 1);
  }
  const atChapter = graph.edges.filter((edge) => edge.kind === 'projection_at_chapter');
  assert.equal(atChapter.length, 4);
  assert.ok(atChapter.some((edge) => edge.from === `projection:chapter-0001::${A_ID}` && edge.to === 'CHAPTER-0001'));
  const ofCharacter = graph.edges.filter((edge) => edge.kind === 'projection_of_character');
  assert.equal(ofCharacter.length, 2);
  assert.ok(ofCharacter.some((edge) => edge.from === `projection:chapter-0001::${A_ID}` && edge.to === 'SRC--characters-tam-son'));
  assert.ok(ofCharacter.some((edge) => edge.from === `projection:chapter-0003::${A_ID}` && edge.to === 'SRC--characters-tam-son'));
  // B has no character node, so her projections are broken links with only
  // the chapter edge — never a link to a phantom profile (spec §5).
  assert.equal(graph.nodes.some((node) => node.id === `profile:${B_ID}`), false);
  for (const node of projections.filter((row) => row.data.characterId === B_ID)) {
    assert.equal(node.status, 'broken-link');
  }
  // The fixture points are drafts (unsettled prose), so the resolvable
  // projections are PROVISIONAL — the Local draft/ready equivalent of the
  // Cloud RAW/EDIT rule.
  for (const node of projections.filter((row) => row.data.characterId === A_ID)) {
    assert.equal(node.status, 'PROVISIONAL');
  }
  assert.ok(graph.nodes.some((node) => node.id === 'CHAPTER-0001' && node.kind === 'chapter'));
  assert.ok(graph.nodes.some((node) => node.id === 'CHAPTER-0003' && node.kind === 'chapter'));
  assert.equal(graph.issues.filter((issue) => issue.severity === 'critical').length, 0);
  const again = await buildStoryGraphProjection({ analyses, timelinePoints: section91Points(), timelineGeneration: generation });
  assert.deepEqual(again.nodes.filter((node) => node.kind === 'character-projection'), projections);
  assert.deepEqual(
    again.edges.filter((edge) => edge.kind.startsWith('projection_')).map((edge) => [edge.kind, edge.from, edge.to]).sort(),
    graph.edges.filter((edge) => edge.kind.startsWith('projection_')).map((edge) => [edge.kind, edge.from, edge.to]).sort(),
  );
});

test('without timeline points the graph has no projection nodes', async () => {
  const graph = await buildStoryGraphProjection({
    analyses,
    chapterCards: [{ chapter: 1, title: 'Mở đầu', outlineNodeIds: [] }],
  });
  assert.equal(graph.nodes.filter((node) => node.kind === 'character-projection').length, 0);
  assert.equal(graph.counts.projectionNodes, 0);
});

test('§9.5: editing chapter 2 stales projections from chapter 2 onward without duplicates', async () => {
  const points = section91Points();
  points[1].projectionStatus = 'stale';
  points[1].projections = points[1].projections.map((projection) => ({ ...projection, stale: true }));
  points[2].projectionStatus = 'stale';
  points[2].projections = points[2].projections.map((projection) => ({ ...projection, stale: true }));
  const graph = await buildStoryGraphProjection({ analyses, timelinePoints: points, timelineGeneration: generation });
  const projections = graph.nodes.filter((node) => node.kind === 'character-projection');
  assert.equal(projections.length, 4);
  assert.equal(new Set(projections.map((node) => node.id)).size, 4);
  assert.equal(projections.find((node) => node.id === `projection:chapter-0002::${B_ID}`).status, 'stale');
  assert.equal(projections.find((node) => node.id === `projection:chapter-0001::${A_ID}`).status, 'PROVISIONAL');
  const edgeIds = graph.edges.map((edge) => edge.id);
  assert.equal(new Set(edgeIds).size, edgeIds.length);
});
