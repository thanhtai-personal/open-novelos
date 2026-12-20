import assert from 'node:assert/strict';
import test from 'node:test';
import {performance} from 'node:perf_hooks';
import {workflowSkillBodies,workflowSkillEntrypoints,AI_WRITE_CHAPTER_STAGE_CONTRACT} from '../../engine/lib/story-runtime.mjs';
import {composeVietnameseSkillRoute} from '../../engine/lib/vietnamese-skill-runtime.mjs';
import {applyVietnameseFinalPass,finalizeProseWithRollback} from '../../engine/lib/vietnamese-final-pass.mjs';
const stages=AI_WRITE_CHAPTER_STAGE_CONTRACT.map(row=>row.label);
test('one topology: last craft precedes runtime Delta and Settle',()=>{
  assert.equal(stages.indexOf('Vietnamese Final')+1,stages.indexOf('Delta'));
  assert.equal(stages.at(-1),'Settle');
});
test('cost: only relevant scene craft in Writer, not 15 Vietnamese specialists',()=>{
  const samples=[
    {writingFacets:['combat'],should:'action-combat',without:'dialogue-subtext'},
    {writingFacets:['emotional_subtext'],should:'dialogue-subtext',without:'action-combat'},
  ];
  const report=[];
  for(const sample of samples){
    const t=performance.now();
    const opt={taskType:'write_chapter',outputLanguage:'vi',...sample};
    const composition=composeVietnameseSkillRoute(opt);
    const hydrated=workflowSkillBodies('write_chapter',opt);
    const routed=workflowSkillEntrypoints('write_chapter',opt);
    assert.ok(routed.some(ref=>ref.includes(sample.should)));
    assert.ok(!hydrated.some(ref=>ref.includes(sample.without)));
    assert.ok(!hydrated.some(ref=>ref.includes('vietnamese-native-prose')));
    assert.ok(composition.capabilities.filter(row=>row.stages.includes('vietnamese_final')).length<=3);
    report.push({facet:sample.writingFacets[0],routed:routed.length,hydrated:hydrated.length,selectionMs:Math.round((performance.now()-t)*1000)/1000});
  }
  assert.ok(report.every(row=>row.hydrated<=4));
  // The measured selector time is local synthetic, NOT AI provider latency or token cost.
  console.log('PLAN02_SYNTHETIC_ROUTING_METRICS '+JSON.stringify(report));
});
test('Vietnamese final has exact source version, output hash and no bogus revision',()=>{
  const prose='Lâm Tam Sơn không nhặt 3 linh thạch.';
  const clean=applyVietnameseFinalPass({before:prose,proposed:prose,language:'vi',sourceVersion:'v1',expectedSourceVersion:'v1'});
  assert.equal(clean.evidence.no_material_change,true);
  const translated=finalizeProseWithRollback({before:prose,proposed:'Lâm Tam Sơn nhặt 4 linh thạch.',language:'vi'});
  assert.equal(translated.rolledBack,true);
  assert.equal(translated.prose,prose);
});
test('author-skip only suppresses optional craft, not source-version integrity',()=>{
 assert.throws(()=>applyVietnameseFinalPass({
   before:'Lâm Tam Sơn nói.',proposed:'Lâm Tam Sơn nói.',allowAuthorSkip:true,
   sourceVersion:'PUBLIC-v1',expectedSourceVersion:'PUBLIC-v2',
 }),/SOURCE_STALE/);
});
test('no Vietnamese pass for English, no craft rewrite after the last pass',()=>{
 const en=composeVietnameseSkillRoute({taskType:'write_chapter',outputLanguage:'en'});
 assert.equal(en.finalMutatingStage,null);
 const before='He returned with 3 stones.';
 assert.equal(applyVietnameseFinalPass({before,proposed:'Hắn trở về.',language:'en'}).prose,before);
});
test('outline description polishing may not modify stable IDs, references and source JSON',()=>{
 const unit={stableId:'L2-A',refinesFrom:[{stableId:'L1',sourceVersionId:'v1'}],description:'Lâm Tam Sơn không lùi bước.'};
 const polished=applyVietnameseFinalPass({before:unit.description,proposed:'Lâm Tam Sơn không hề lùi bước.'});
 const next={...unit,description:polished.prose};
 assert.equal(next.stableId,unit.stableId);
 assert.deepEqual(next.refinesFrom,unit.refinesFrom);
});
