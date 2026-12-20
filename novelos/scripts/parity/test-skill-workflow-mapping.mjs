import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {AI_WRITE_CHAPTER_STAGE_CONTRACT,AI_WRITE_CHAPTER_PIPELINE_LABEL} from '../../engine/lib/story-runtime.mjs';
import {composeVietnameseSkillRoute} from '../../engine/lib/vietnamese-skill-runtime.mjs';
import {validateStageTransition} from '../../engine/lib/creative-workflow-contract.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const read=(p)=>fs.readFile(path.join(root,p),'utf8');
const [guide,guideIndex,nativeIndex,native,writer,globalDocs,adr]=await Promise.all([
  read('skills/skill-orchestration-guide/SKILL.md'),
  read('skills/skill-orchestration-guide/skill.index.json'),
  read('skills/vietnamese-native-prose/skill.index.json'),
  read('skills/vietnamese-native-prose/SKILL.md'),
  read('skills/novel-writing/SKILL.md'),
  read('docs/system/04_WRITING_WORKFLOW_AND_SKILLS.md'),
  read('docs/decisions/ADR-010-vietnamese-writing-skill-composition.md'),
]);
assert.equal(JSON.parse(guideIndex).version,4);
assert.deepEqual(JSON.parse(nativeIndex).indexing.runtimeStages,['vietnamese_final']);
assert.deepEqual(JSON.parse(nativeIndex).indexing.supportedModes,['POLISH']);
assert.deepEqual(AI_WRITE_CHAPTER_STAGE_CONTRACT.map(x=>x.label),
  ['Scene Planner','Writer','Critic','Reviser','Writing Eval','Vietnamese Final','Delta','Settle']);
assert.ok(AI_WRITE_CHAPTER_PIPELINE_LABEL.endsWith('Vietnamese Final → Delta → Settle'));
for(const str of [guide,globalDocs,adr])
  assert.ok(str.includes('Vietnamese Final → Delta'), 'Active guide/docs must describe last skill before runtime Delta');
assert.match(native,/VIETNAMESE_FINAL \/ POLISH/u);
assert.match(writer,/Vietnamese Final POLISH/u);
assert.deepEqual(validateStageTransition('VIETNAMESE_FINAL','NARRATIVE_DELTA'),
 {from:'VIETNAMESE_FINAL',to:'NARRATIVE_DELTA'});
assert.throws(()=>validateStageTransition('NARRATIVE_DELTA','VIETNAMESE_FINAL'),/transition/u);
const routed=composeVietnameseSkillRoute({taskType:'write_chapter',outputLanguage:'vi',writingFacets:['combat','relationship']});
const last=routed.capabilities.filter(x=>x.stages.includes('vietnamese_final'));
assert.ok(last.some(x=>x.sourceRef.endsWith('/vietnamese-native-prose/SKILL.md')));
assert.ok(last.length<=3, 'Do not load the whole Vietnamese catalog');
assert.ok(routed.capabilities.some(x=>x.sourceRef.endsWith('/action-combat/SKILL.md')));
const english=composeVietnameseSkillRoute({taskType:'write_chapter',outputLanguage:'en'});
assert.equal(english.finalMutatingStage,null);
assert.equal(english.capabilities.filter(x=>x.stages.includes('vietnamese_final')).length,0);
console.log(JSON.stringify({ok:true,contract:'skill-workflow-mapping',version:4,finalStage:'VIETNAMESE_FINAL'}));
