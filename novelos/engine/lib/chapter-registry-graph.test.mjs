import test from 'node:test';
import assert from 'node:assert/strict';
import { chapterGraphCardsFromRegistry, missingChapterGraphBindings } from './chapter-registry-graph.mjs';
import { buildStoryGraphProjection, outlineGraphStatusFromGraph } from './story-graph-runtime.mjs';
import { deriveChapterWriteEnvelope } from './chapter-node-runtime.mjs';
import { requireApprovedOutlineNodes } from './ai-approved-outline-gate.mjs';

test('the current chapter list restores missing planned chapter graph nodes before AI writes', async () => {
  const cards = chapterGraphCardsFromRegistry([], [
    { chapter: 1, title: 'Mở đầu', summary: 'Đang viết', outlineNodeIds: ['OUTLINE-1'] },
    { chapter: 2, title: 'Tiếp nối', summary: 'Kế tiếp', outlineNodeIds: ['OUTLINE-2'] },
  ]);
  const graph = await buildStoryGraphProjection({
    outlineNodes: [
      { id: 'OUTLINE-1', title: 'Mở đầu', type: 'arc', status: 'APPROVED', chapterizationGate: 'READY', characterRefs: [], worldRefs: [], canonRefs: [] },
      { id: 'OUTLINE-2', title: 'Tiếp nối', type: 'arc', status: 'APPROVED', chapterizationGate: 'READY', characterRefs: [], worldRefs: [], canonRefs: [] },
    ],
    chapterCards: cards,
  });

  assert.deepEqual(graph.nodes.filter((node) => node.kind === 'chapter').map((node) => node.id),
    ['CHAPTER-0001', 'CHAPTER-0002']);
  assert.ok(graph.edges.some((edge) => edge.kind === 'chapter_candidate_outline'
    && edge.from === 'CHAPTER-0001' && edge.to === 'OUTLINE-1'));
  assert.ok(graph.edges.some((edge) => edge.kind === 'sequence_next'
    && edge.from === 'CHAPTER-0001' && edge.to === 'CHAPTER-0002'));
  assert.deepEqual(requireApprovedOutlineNodes({
    operation: 'continue chapter 1',
    outlineGraph: outlineGraphStatusFromGraph(graph),
    outlineNodeIds: cards[0].outlineNodeIds,
  }), ['OUTLINE-1']);
  assert.equal(deriveChapterWriteEnvelope({ chapter: 1, card: cards[0], graph, usage: { rows: [] } }).valid, true);
  assert.deepEqual(missingChapterGraphBindings(graph, 1, cards[0].outlineNodeIds), []);
  assert.deepEqual(missingChapterGraphBindings(graph, 3, []), ['CHAPTER-0003']);
  assert.deepEqual(missingChapterGraphBindings(graph, 1, ['OUTLINE-2']), ['OUTLINE-2']);
});

test('legacy registry rows inherit exact source lineage without inventing new outline links', () => {
  const source = [{ chapter: 1, title: 'Nguồn', file: 'canon/06-danh-sach-chuong/current.md', outlineNodeIds: ['OUTLINE-1'] }];
  assert.deepEqual(chapterGraphCardsFromRegistry(source, [
    { chapter: 1, title: 'Bản tác giả', sourcePath: source[0].file },
  ])[0].outlineNodeIds, ['OUTLINE-1']);
  assert.deepEqual(chapterGraphCardsFromRegistry(source, [
    { chapter: 1, title: 'Chương khác', sourcePath: null },
  ])[0].outlineNodeIds, []);
  assert.deepEqual(chapterGraphCardsFromRegistry(source, [
    { chapter: 1, title: 'Tác giả bỏ liên kết', sourcePath: source[0].file, outlineNodeIds: [] },
  ])[0].outlineNodeIds, []);
});

test('invalid chapter-list rows cannot silently produce a partial graph', () => {
  assert.throws(() => chapterGraphCardsFromRegistry([], [
    { chapter: 1, title: 'Một' }, { chapter: 1, title: 'Trùng' },
  ]), /duplicate chapter 1/u);
});
