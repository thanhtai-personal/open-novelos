import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CREATIVE_STAGE_ORDER,
  createCreativeContextPackage,
  planSkillInvocations,
  stageModeForTask,
  validateCriticResult,
  validateNarrativeDeltaContract,
  validateReviserResult,
  validateSkillInvocation,
  validateStageTransition,
} from './creative-workflow-contract.mjs';

test('Writer routes GENERATE while Critic and Reviser own DIAGNOSE and REWRITE', () => {
  assert.deepEqual(stageModeForTask('write_chapter'), { stage:'WRITER', mode:'GENERATE' });
  assert.deepEqual(stageModeForTask('writing_feedback'), { stage:'CRITIC', mode:'DIAGNOSE' });
  assert.deepEqual(stageModeForTask('prose_revise'), { stage:'REVISER', mode:'REWRITE' });
});

test('canonical creative stages include runtime-owned Delta and Settlement in order', () => {
  assert.deepEqual(CREATIVE_STAGE_ORDER, [
    'CONTEXT_COMPILE','SCENE_PLANNER','WRITER','CRITIC','REVISER',
    'WRITING_EVAL','VIETNAMESE_FINAL','NARRATIVE_DELTA','SETTLEMENT','PACKAGING',
  ]);
  assert.doesNotThrow(() => validateStageTransition('REVISER','WRITING_EVAL'));
  assert.doesNotThrow(() => validateStageTransition('WRITING_EVAL','VIETNAMESE_FINAL'));
  assert.doesNotThrow(() => validateStageTransition('VIETNAMESE_FINAL','NARRATIVE_DELTA'));
  assert.throws(() => validateStageTransition('VIETNAMESE_FINAL','WRITER'),/transition/u);
  assert.throws(() => validateStageTransition('WRITER','SETTLEMENT'), /transition.*WRITER.*SETTLEMENT/i);
});

test('invocation validator enforces active status stage mode scope and mutation ownership', () => {
  const skill={
    name:'vi-prose',status:'ACTIVE',scope:'PROJECT',source:'project-a',
    allowedStages:['CRITIC','REVISER'],supportedModes:['DIAGNOSE','REWRITE'],
    capabilityClass:'TRANSFORMATION',mutationScopes:['PROSE_EXPRESSION'],
  };
  assert.doesNotThrow(() => validateSkillInvocation({
    skill,stage:'CRITIC',mode:'DIAGNOSE',projectId:'project-a',
  }));
  assert.throws(() => validateSkillInvocation({skill:{...skill,status:'DEPRECATED'},stage:'CRITIC',mode:'DIAGNOSE',projectId:'project-a'}), /ACTIVE/);
  assert.throws(() => validateSkillInvocation({skill,stage:'WRITER',mode:'DIAGNOSE',projectId:'project-a'}), /WRITER/);
  assert.throws(() => validateSkillInvocation({skill,stage:'CRITIC',mode:'REWRITE',projectId:'project-a'}), /Critic.*DIAGNOSE/i);
  assert.throws(() => validateSkillInvocation({skill,stage:'REVISER',mode:'REWRITE',projectId:'project-b'}), /project/i);
  assert.throws(() => validateSkillInvocation({skill:{...skill,mutationScopes:['CANON']},stage:'CRITIC',mode:'DIAGNOSE',projectId:'project-a'}), /mutation scope CANON/i);
});

test('Critic cannot return authoritative mutation or rewritten prose', () => {
  assert.throws(() => validateCriticResult({ revisedProse:'mutated' }), /Critic.*diagnostic/i);
  assert.throws(() => validateCriticResult({ status:'DONE', findings:[] }), /status.*DONE/i);
  assert.deepEqual(validateCriticResult({
    findings:[{location:'p1',issue:'lặp từ',severity:'medium',suggestedDirection:'rút gọn',constraintRisk:'none'}],
  }).findings.length,1);
});

test('Reviser preserves the compiled context identity', () => {
  const context=createCreativeContextPackage({
    taskId:'t1',projectId:'p1',storyId:'s1',knowledgeVersion:'kv1',
    language:'vi',styleProfile:'VI_CLASSICAL_XIANXIA',styleIntensity:0.8,
    provenanceRefs:[{source:'canon/a.md'}],pov:{characterId:'c1'},knowledgeState:{},lockedConstraints:[],
  });
  assert.equal(Object.isFrozen(context),true);
  assert.doesNotThrow(() => validateReviserResult({ revisedProse:'Văn bản.', context }, context));
  assert.throws(() => validateReviserResult({ revisedProse:'Văn bản.', context:{...context,knowledgeVersion:'kv2'} }, context), /knowledgeVersion/);
  assert.throws(() => validateReviserResult({ revisedProse:'Văn bản.', context, status:'SETTLED' }, context), /status.*SETTLED/i);
});

test('Narrative Delta requires target source version freshness and provenance', () => {
  const delta={
    target:{type:'CHAPTER',id:'chapter-1'},sourceProseVersion:'prose-v2',knowledgeVersion:'kv2',
    provenanceRefs:[{source:'manuscript/drafts/1.md'}],hookOps:[],nodeUsage:{outlineNodeIds:[]},stateEvents:[],
  };
  assert.doesNotThrow(() => validateNarrativeDeltaContract(delta,{knowledgeVersion:'kv2',sourceProseVersion:'prose-v2'}));
  assert.throws(() => validateNarrativeDeltaContract({...delta,knowledgeVersion:'kv1'},{knowledgeVersion:'kv2',sourceProseVersion:'prose-v2'}), /knowledgeVersion/);
  assert.throws(() => validateNarrativeDeltaContract({...delta,provenanceRefs:[]},{knowledgeVersion:'kv2',sourceProseVersion:'prose-v2'}), /provenance/);
});

test('dispatch plan records exact skill version, stage, mode and reasons', () => {
  const plan=planSkillInvocations([{
    skillId:'skill-1',name:'auditor',sourceRef:'@novelos/skills/auditor/SKILL.md',sourceHash:'hash-4',status:'ACTIVE',scope:'SYSTEM',source:'novelos',version:4,
    allowedStages:['CRITIC'],supportedModes:['DIAGNOSE'],reasons:['facet:word-choice'],
  }],{projectId:'project-1',knowledgeVersion:'kv-4'});
  assert.deepEqual(plan,[{
    skillId:'skill-1',slug:'auditor',skillVersion:4,versionId:'skill-1@4',stage:'CRITIC',mode:'DIAGNOSE',reasons:['facet:word-choice'],
    knowledgeVersion:'kv-4',source:'novelos',scope:'SYSTEM',sourceRef:'@novelos/skills/auditor/SKILL.md',sourceVersion:'hash-4',
  }]);
});

test('the last Vietnamese craft skill only owns POLISH, not settlement',()=>{
  const skill={skillId:'native-vi',version:4,status:'ACTIVE',scope:'GLOBAL',
    allowedStages:['VIETNAMESE_FINAL'],supportedModes:['POLISH'],
    sourceRef:'@novelos/skills/vietnamese-native-prose/SKILL.md'};
  assert.doesNotThrow(()=>validateSkillInvocation({skill,stage:'VIETNAMESE_FINAL',mode:'POLISH',projectId:'p'}));
  assert.throws(()=>validateSkillInvocation({skill,stage:'REVISER',mode:'REWRITE',projectId:'p'}),/REVISER/);
  assert.throws(()=>validateSkillInvocation({...{skill:{...skill,mutationScopes:['CANON']},stage:'VIETNAMESE_FINAL',mode:'POLISH',projectId:'p'}}),/mutation scope/u);
});
