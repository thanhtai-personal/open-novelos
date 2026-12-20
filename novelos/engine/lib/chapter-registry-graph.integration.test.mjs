import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'novelos-chapter-graph-'));
process.env.NOVEL_OS_ROOT = root;

try {
  const { buildStoryIndex, prepareStoryTask, syncStoryKnowledge } = await import('./story-runtime.mjs');
  const { storyGraphStatus } = await import('./story-graph-runtime.mjs');
  const configFile = path.join(root, '.novelos', 'config', 'novel-os.json');
  const registryFile = path.join(root, '.novelos', 'plans', 'chapter-list', 'draft.json');
  const authorDraftFile = path.join(root, 'manuscript', 'drafts', '0001_Chuong-1.md');
  const authorProse = '# Chương 1\n\nTác giả đang viết dở.\n';
  await Promise.all([
    fsp.mkdir(path.dirname(configFile), { recursive: true }),
    fsp.mkdir(path.dirname(registryFile), { recursive: true }),
    fsp.mkdir(path.dirname(authorDraftFile), { recursive: true }),
  ]);
  await fsp.writeFile(configFile, JSON.stringify({
    projectId: 'chapter-graph-test', authorityRoots: [], chapterRoots: [],
    storyGraph: { sourceRoots: [] }, storyRuntime: {},
  }));
  await fsp.writeFile(authorDraftFile, authorProse);
  await fsp.writeFile(registryFile, JSON.stringify({ rows: [
    { chapter: 1, title: 'Mở đầu', summary: 'Bản tác giả', outlineNodeIds: ['OUTLINE-1'] },
  ] }));

  const first = await buildStoryIndex({ force: false });
  assert.equal(first.reused, false);
  assert.ok((await storyGraphStatus()).nodes.some((node) => node.id === 'CHAPTER-0001'));
  await syncStoryKnowledge({ force: false, reason: 'chapter-graph-regression-test' });
  assert.equal(JSON.parse(await fsp.readFile(registryFile, 'utf8')).rows.length, 1);
  const blocked = await prepareStoryTask({
    task: 'write_chapter', chapter: 'chapter-0001', query: 'Viết tiếp Chương 1',
    requireGraphContext: true,
  });
  assert.equal(blocked.ok, false);
  assert.ok(blocked.blocked.some((reason) => reason.includes('missing outline node(s): OUTLINE-1')));

  await fsp.writeFile(registryFile, JSON.stringify({ rows: [
    { chapter: 1, title: 'Mở đầu', summary: 'Bản tác giả', outlineNodeIds: ['OUTLINE-1'] },
    { chapter: 2, title: 'Tiếp nối', summary: 'Chương kế tiếp', outlineNodeIds: ['OUTLINE-2'] },
  ] }));
  const second = await buildStoryIndex({ force: false });
  const graph = await storyGraphStatus();
  assert.equal(second.reused, false);
  assert.ok(graph.nodes.some((node) => node.id === 'CHAPTER-0002'));
  assert.ok(graph.edges.some((edge) => edge.kind === 'sequence_next'
    && edge.from === 'CHAPTER-0001' && edge.to === 'CHAPTER-0002'));
  assert.equal((await buildStoryIndex({ force: false })).reused, true);
  assert.equal(await fsp.readFile(authorDraftFile, 'utf8'), authorProse);

  const dirtyFile = path.join(root, '.novelos', 'state', 'graph', 'dirty-nodes.json');
  await fsp.writeFile(dirtyFile, '{invalid json');
  await assert.rejects(() => storyGraphStatus(), /JSON không hợp lệ/u);
} finally {
  assert.equal(path.dirname(path.resolve(root)), path.resolve(os.tmpdir()));
  await fsp.rm(root, { recursive: true, force: true });
}
