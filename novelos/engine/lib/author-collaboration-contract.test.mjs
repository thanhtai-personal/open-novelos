import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';
import { AUTHOR_COLLABORATION_CONTRACT } from '../../shared/author-collaboration-contract.mjs';

const root = new URL('../../', import.meta.url);
const read = (path) => fs.readFile(new URL(path, root), 'utf8');

test('collaboration contract gives the author final authority and requires evidence-based pushback', () => {
  assert.match(AUTHOR_COLLABORATION_CONTRACT, /51%[^\n]*quyết định cuối/iu);
  assert.match(AUTHOR_COLLABORATION_CONTRACT, /49%[^\n]*ý kiến độc lập/iu);
  assert.match(AUTHOR_COLLABORATION_CONTRACT, /không xu nịnh/iu);
  assert.match(AUTHOR_COLLABORATION_CONTRACT, /tạo bất đồng giả/iu);
  assert.match(AUTHOR_COLLABORATION_CONTRACT, /làm đúng hướng tác giả chọn/iu);
});

test('story-building runtimes include the shared collaboration contract', async () => {
  const [storyWorkflow, ollamaRuntime, authoringAi] = await Promise.all([
    read('engine/lib/story-workflow-runtime.mjs'),
    read('engine/lib/ollama-runtime.mjs'),
    read('web/src/modules/authoring/infrastructure/authoring-ai.server.ts'),
  ]);

  for (const source of [storyWorkflow, ollamaRuntime, authoringAi]) {
    assert.ok(
      source.match(/AUTHOR_COLLABORATION_CONTRACT/gu)?.length >= 2,
      'runtime must import and interpolate the shared collaboration contract',
    );
  }
});

test('exported author skills teach constructive disagreement without taking canon authority', async () => {
  const [authorSkill, outlineSkill, chapterSkill, vietnameseConversationSkill] = await Promise.all([
    'plugins/gpt-plus/skills/novelos-author-workflow/SKILL.md',
    'plugins/gpt-plus/skills/novelos-outline-workflow/SKILL.md',
    'plugins/gpt-plus/skills/novelos-chapter-continuity/SKILL.md',
    'plugins/gpt-plus/skills/novelos-vietnamese-author-conversation/SKILL.md',
  ].map(read));

  for (const skill of [authorSkill, outlineSkill, chapterSkill]) {
    assert.match(skill, /Do not reflexively agree or praise/u);
    assert.match(skill, /author has 51% and the final decision/u);
    assert.match(skill, /AI has 49% responsibility/u);
    assert.match(skill, /offer concrete alternatives/u);
    assert.match(skill, /contextHygienePolicy/u);
    assert.match(skill, /routing\/index\/graph references/u);
    assert.match(skill, /Do not exhaustively read a long document/u);
    assert.match(skill, /splitting future edits\/proposals into smaller owners/u);
    assert.match(skill, /Do not split an atomic owner or contiguous chapter prose/u);
  }

  assert.match(vietnameseConversationSkill, /Không xu nịnh/iu);
  assert.match(vietnameseConversationSkill, /tác giả giữ 51% quyền quyết định cuối/iu);
  assert.match(vietnameseConversationSkill, /phương án thay thế cùng cái được\/mất/iu);
});
