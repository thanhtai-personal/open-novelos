import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../../', import.meta.url);
const read = (path) => fs.readFile(new URL(path, root), 'utf8');

test('all canon records are optional regardless of metadata or legacy mode labels', async () => {
  const [router, glossary, outline, novel, living] = await Promise.all([
    read('docs/GPTs/K00_ROUTER_AUTHORITY.md'),
    read('docs/system/11_CORE_CREATIVE_TERMINOLOGY.md'),
    read('skills/outline-engineering/SKILL.md'),
    read('skills/novel-writing/SKILL.md'),
    read('skills/living-outline-generation/SKILL.md'),
  ]);

  assert.match(router, /Bỏ qua hoàn toàn các metadata\/nhãn như `option`, `required`, `hard`, `soft`/u);
  assert.match(router, /Không tồn tại chế độ khiến canon trở thành ràng buộc sáng tác bắt buộc/u);
  assert.match(glossary, /Mọi mục canon đều là OPTION khi sáng tác/u);
  assert.match(outline, /Every canon record is an optional source/u);
  assert.match(novel, /Canon không phải ràng buộc bắt buộc/u);
  assert.match(living, /Every canon entry is optional/u);
});

test('canon divergence alone is never a continuity or integrity blocker', async () => {
  const [critic, graph, orchestrator] = await Promise.all([
    read('skills/fiction-critic/SKILL.md'),
    read('plugins/gpt-plus/skills/novelos-outline-workflow/references/outline-graph.md'),
    read('skills/skill-orchestration-guide/SKILL.md'),
  ]);

  assert.match(critic, /Canon divergence is never an integrity violation by itself/u);
  assert.match(graph, /Canon divergence alone is not an integrity error/u);
  assert.match(orchestrator, /Canon-narrative divergence alone is not a structural integrity failure/u);
});

test('creative flexibility preserves source ownership, provenance and approval boundaries', async () => {
  const [outline, novel, orchestrator, gptOutline] = await Promise.all([
    read('skills/outline-engineering/SKILL.md'),
    read('skills/novel-writing/SKILL.md'),
    read('skills/skill-orchestration-guide/SKILL.md'),
    read('plugins/gpt-plus/skills/novelos-outline-workflow/SKILL.md'),
  ]);

  assert.match(outline, /Never mutate a canon owner/u);
  assert.match(novel, /Never mutate canon owners/u);
  assert.match(orchestrator, /permissions, exact source\/version handling, Graph structure, Delta provenance/u);
  assert.match(gptOutline, /falsify Graph links/u);
});
