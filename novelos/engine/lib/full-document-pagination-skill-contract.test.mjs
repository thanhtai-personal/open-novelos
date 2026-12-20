import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../../', import.meta.url);
const read = (path) => fs.readFile(new URL(path, root), 'utf8');

const adapters = [
  'plugins/gpt-plus/skills/novelos-author-workflow/SKILL.md',
  'plugins/gpt-plus/skills/novelos-chapter-continuity/SKILL.md',
  'plugins/gpt-plus/skills/novelos-outline-workflow/SKILL.md',
  'plugins/claude/skills/novelos-author-workflow/SKILL.md',
  'plugins/claude/skills/novelos-chapter-continuity/SKILL.md',
  'plugins/claude/skills/novelos-outline-workflow/SKILL.md',
];

const mandatoryRules = [
  '- **Choose read scope explicitly:**',
  '- **FULL Markdown via `getStoryDocument`:**',
  '- **FULL structured outline JSON:**',
  '- **Other FULL resources:**',
  '- **Inventory pages are different:**',
  '- **Verify before claiming FULL:**',
];

test('GPT and Claude author/outline/chapter adapters share the full-read contract', async () => {
  const content = await Promise.all(adapters.map(read));

  for (const [index, skill] of content.entries()) {
    for (const rule of mandatoryRules) {
      assert.ok(skill.includes(rule), `${adapters[index]} missing: ${rule}`);
    }
    assert.match(skill, /nextContentOffset[^\n]*null/u, adapters[index]);
    assert.match(skill, /nextContentJsonOffset[^\n]*null/u, adapters[index]);
    assert.match(skill, /baseVersionId/u, adapters[index]);
    assert.match(skill, /baseOwnerRevision/u, adapters[index]);
    assert.match(skill, /PARTIAL_READ/u, adapters[index]);
    assert.match(skill, /STALE_READ/u, adapters[index]);
    assert.match(skill, /not server API states/u, adapters[index]);
  }

  for (const rule of mandatoryRules) {
    const getRule = (skill) => skill.split('\n').find((line) => line.startsWith(rule));
    const baseline = getRule(content[0]);
    for (const [index, skill] of content.entries()) {
      assert.equal(getRule(skill), baseline, `contract drift in ${adapters[index]}`);
    }
  }
});

test('source-facing creative skills do not accept incomplete chapter reads', async () => {
  const [novel, reverse] = await Promise.all([
    read('skills/novel-writing/SKILL.md'),
    read('skills/reverse-story-engineering/SKILL.md'),
  ]);

  for (const [path, skill] of [
    ['skills/novel-writing/SKILL.md', novel],
    ['skills/reverse-story-engineering/SKILL.md', reverse],
  ]) {
    assert.match(skill, /contentOffset=0/u, path);
    assert.match(skill, /nextContentOffset/u, path);
    assert.match(skill, /baseVersionId/u, path);
    assert.match(skill, /PARTIAL_READ/u, path);
  }
  assert.match(novel, /nextContentJsonOffset=null/u);
  assert.match(reverse, /each chapter in the chosen batch/u);
});
