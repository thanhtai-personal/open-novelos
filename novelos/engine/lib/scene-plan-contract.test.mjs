import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { createScenePlanTemplate } from './writing-runtime.mjs';

const plan=createScenePlanTemplate({
  taskId:'task-1',
  taskType:'write_chapter',
  range:{from:7,to:7},
  exactCard:{chapter:7,title:'Ngã rẽ',plot:'Giao thủ trên lôi đài',outlineNodeIds:['OUTLINE-7'],canonNodeIds:['CANON-3']},
  facets:[],
  freshness:{sourceHash:'source-123',knowledgeVersion:'knowledge-123'},
});

assert.equal(plan.sceneObjective,'');
assert.equal(plan.entryState,'');
assert.equal(plan.conflictVector,'');
assert.deepEqual(plan.requiredHookCarryForward,[]);
assert.deepEqual(plan.provenance,{outlineNodeIds:['OUTLINE-7'],canonNodeIds:['CANON-3']});
assert.deepEqual(plan.freshness,{sourceHash:'source-123',knowledgeVersion:'knowledge-123'});
assert.equal(plan.registerHint,'concise');
assert.equal(plan.scenes[0].registerHint,'concise');
assert.equal('nodeUsage' in plan,false,'Planning provenance must never become settled node usage.');

console.log('scene-plan-contract: PASS');

const sceneCraft = readFileSync(new URL('../../skills/scene-beat-planning/SKILL.md', import.meta.url), 'utf8');
const sceneCraftReference = readFileSync(new URL('../../skills/scene-beat-planning/references/chapter-scene-craft.md', import.meta.url), 'utf8');
const novelCraft = readFileSync(new URL('../../skills/novel-writing/SKILL.md', import.meta.url), 'utf8');
const outlineSkill = readFileSync(new URL('../../skills/outline-engineering/SKILL.md', import.meta.url), 'utf8');
const storyArchitecture = readFileSync(new URL('../../skills/outline-engineering/references/story-architecture.md', import.meta.url), 'utf8');

for (const field of [
  '`sceneObjective`',
  '`entryState`',
  '`conflictVector`',
  '`scenes[].beats[]`',
  '`revelationOrTurn`',
  '`exitState`',
  '`costOrResidue`',
  '`requiredHookCarryForward`',
]) {
  assert.ok(sceneCraft.includes(field), `Scene craft must map its concepts to ${field}`);
}
assert.match(sceneCraft, /Không tự tạo field mới/u);
assert.match(sceneCraft, /\| Cái giá, tổn thất, món nợ, dư âm \| `costOrResidue` \|/u);
assert.match(sceneCraft, /\| Câu hỏi, nghĩa vụ hoặc áp lực cần giữ sống sang phần sau \| `requiredHookCarryForward` \|/u);
assert.match(sceneCraft, /\| Chức năng riêng \/ điều chương cần đem lại \| `sceneObjective`/u);
assert.match(sceneCraft, /Khi tạo mới, sửa hoặc đánh giá chapter card\/scene plan/u);
assert.match(sceneCraft, /Khi chỉ viết prose theo scene plan đã duyệt, không nạp reference này/u);
assert.match(sceneCraft, /references\/chapter-scene-craft\.md/u);
assert.match(sceneCraftReference, /Hook không đồng nghĩa cliffhanger/iu);
assert.match(sceneCraftReference, /Phân biệt các chương liên tiếp/u);
assert.doesNotMatch(novelCraft, /immediate want → resistance → tactic → turn → consequence/u);
assert.doesNotMatch(novelCraft, /Cliffhangers are one tool, not a quota/u);
assert.match(novelCraft, /novelos-scene-beat-planning/u);
assert.doesNotMatch(novelCraft, /## Scene card tối thiểu/u);
assert.match(outlineSkill, /references\/story-architecture\.md/u);
assert.match(outlineSkill, /không nạp mặc định/u);
assert.match(storyArchitecture, /Động cơ kịch tính/u);
assert.match(storyArchitecture, /Sinh thái tuyến chính và tuyến phụ/u);

console.log('creative-craft-contract: PASS');
