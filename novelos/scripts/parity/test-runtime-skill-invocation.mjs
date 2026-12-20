import assert from 'node:assert/strict';

import {
  createCreativeContextPackage, planSkillInvocations, validateReviserResult,
} from '../../engine/lib/creative-workflow-contract.mjs';

const context=createCreativeContextPackage({
  taskId:'task-1',projectId:'project-a',storyId:'project-a',knowledgeVersion:'kv-371',
  language:'vi',styleProfile:'VI_CLASSICAL_XIANXIA',styleIntensity:0.8,
  provenanceRefs:[{source:'canon/a.md',hash:'h1'}],pov:{characterId:'pov-1'},
  knowledgeState:{},lockedConstraints:['preserve-canon'],
});
const reviserContext={...context};
assert.doesNotThrow(()=>validateReviserResult({revisedProse:'Bản sửa.',context:reviserContext},context));
assert.equal(context.language,'vi');
assert.equal(context.styleProfile,'VI_CLASSICAL_XIANXIA');
assert.equal(context.styleIntensity,0.8);

const invocations=planSkillInvocations([{
  skillId:'skill-vi',name:'vietnamese-prose',sourceRef:'@novelos/skills/vietnamese-prose/SKILL.md',
  sourceHash:'source-v3',version:3,status:'ACTIVE',scope:'PROJECT',source:'project-a',
  allowedStages:['WRITER','CRITIC','REVISER'],supportedModes:['GENERATE','DIAGNOSE','REWRITE'],
  reasons:['language:vi'],
}],{projectId:'project-a',knowledgeVersion:context.knowledgeVersion});

assert.deepEqual(invocations.map((row)=>[row.stage,row.mode]),[
  ['WRITER','GENERATE'],['CRITIC','DIAGNOSE'],['REVISER','REWRITE'],
]);
assert.ok(invocations.every((row)=>row.slug && row.versionId==='skill-vi@3' && row.sourceVersion==='source-v3'));
assert.equal(planSkillInvocations([{
  skillId:'old',status:'DEPRECATED',scope:'SYSTEM',source:'novelos',allowedStages:['WRITER'],supportedModes:['GENERATE'],
}],{projectId:'project-a',knowledgeVersion:'kv-371'}).length,0);
assert.throws(()=>planSkillInvocations([{
  skillId:'leak',version:1,status:'ACTIVE',scope:'PROJECT',source:'project-b',allowedStages:['WRITER'],supportedModes:['GENERATE'],
}],{projectId:'project-a',knowledgeVersion:'kv-371'}),/project/i);

console.log(JSON.stringify({ok:true,contract:'runtime-skill-invocation',invocations:invocations.length},null,2));
