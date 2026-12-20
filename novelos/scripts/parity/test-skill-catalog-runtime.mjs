import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { buildSkillCatalog, rankSkillCatalog } from '../../engine/lib/skill-catalog.mjs';

const fixtureRoot=await fsp.mkdtemp(path.join(os.tmpdir(),'novelos-skill-catalog-'));

try {
  const appRoot=path.join(fixtureRoot,'app');
  const projectRoot=path.join(fixtureRoot,'project');
  const systemSkill=path.join(appRoot,'skills','scene-tension','SKILL.md');
  const metaSkill=path.join(appRoot,'skills','novelos-skill-orchestration-guide','SKILL.md');
  const metaIndex=path.join(appRoot,'skills','novelos-skill-orchestration-guide','skill.index.json');
  const projectSkill=path.join(projectRoot,'skills','quiet-dialogue','SKILL.md');
  const projectIndex=path.join(projectRoot,'skills','quiet-dialogue','skill.index.json');
  const catalogFile=path.join(projectRoot,'.novelos','indexes','skill-catalog.json');
  await fsp.mkdir(path.dirname(systemSkill),{recursive:true});
  await fsp.mkdir(path.dirname(metaSkill),{recursive:true});
  await fsp.mkdir(path.dirname(projectSkill),{recursive:true});
  await fsp.writeFile(systemSkill,'---\nname: scene-tension\ndescription: Raise tension in action scenes.\n---\n\n# Secret body marker\n','utf8');
  await fsp.writeFile(metaSkill,'---\nname: novelos-skill-orchestration-guide\ndescription: Meta routing guide.\n---\n','utf8');
  await fsp.writeFile(metaIndex,JSON.stringify({name:'novelos-skill-orchestration-guide',version:3,status:'ACTIVE',indexing:{category:'governance',allowedStages:['WRITER'],supportedModes:['GENERATE'],taskTypes:['write_chapter']}}),'utf8');
  await fsp.writeFile(projectSkill,'---\nname: quiet-dialogue\ndescription: Shape quiet relationship dialogue.\n---\n\n# Another secret body marker\n','utf8');
  await fsp.writeFile(projectIndex,JSON.stringify({
    schemaVersion:'1.0',name:'quiet-dialogue',version:2,status:'DEPRECATED',indexing:{
      category:'writing-craft',keywords:['dialogue','subtext'],triggerPhrases:['quiet dialogue'],
      negativeTriggers:['action scene'],taskTypes:['write_chapter'],writingFacets:['relationship'],priority:100,
      languages:['vi'],genres:['romance'],compatibleWith:['novelos-vietnamese-prose-core'],
      conflictsWith:['machine-translation-output'],requires:['novelos-vietnamese-prose-core'],
      runtimeStages:['writer','critic','reviser'],canModifyProse:true,canModifyCanon:true,canCommitState:true,
      supportedModes:['GENERATE','DIAGNOSE','REWRITE'],capabilityClass:'TRANSFORMATION',mutationScopes:['prose'],
    },
  },null,2),'utf8');

  const options={
    sourceFiles:[systemSkill,metaSkill,projectSkill],catalogFile,appRoot,projectRoot,
    globalSkillsRoot:path.join(appRoot,'skills'),userSkillsRoot:path.join(appRoot,'user-skills'),projectId:'fixture',
  };
  const first=await buildSkillCatalog({...options,force:true});
  assert.equal(first.entries.length,3);
  assert.equal(first.entries.find((row)=>row.name==='quiet-dialogue')?.scope,'PROJECT');
  assert.equal(first.entries.find((row)=>row.name==='quiet-dialogue')?.version,2);
  assert.equal(first.entries.find((row)=>row.name==='quiet-dialogue')?.status,'DEPRECATED');
  assert.deepEqual(first.entries.find((row)=>row.name==='quiet-dialogue')?.languages,['vi']);
  assert.deepEqual(first.entries.find((row)=>row.name==='quiet-dialogue')?.genres,['romance']);
  assert.deepEqual(first.entries.find((row)=>row.name==='quiet-dialogue')?.runtimeStages,['writer','critic','reviser']);
  assert.deepEqual(first.entries.find((row)=>row.name==='quiet-dialogue')?.allowedStages,['WRITER','CRITIC','REVISER']);
  assert.equal(first.entries.find((row)=>row.name==='quiet-dialogue')?.canModifyProse,true);
  assert.equal(first.entries.find((row)=>row.name==='quiet-dialogue')?.canModifyCanon,false);
  assert.equal(first.entries.find((row)=>row.name==='quiet-dialogue')?.canCommitState,false);
  assert.ok(!JSON.stringify(first).includes('secret body marker'),'Catalog must not retain skill bodies');

  const second=await buildSkillCatalog(options);
  assert.equal(second.generatedAt,first.generatedAt,'Unchanged metadata/source should reuse the catalog');

  const positive=rankSkillCatalog(first,{query:'write a quiet dialogue with subtext',taskType:'write_chapter',writingFacets:['relationship']});
  const negative=rankSkillCatalog(first,{query:'write an action scene',taskType:'write_chapter',includeInactive:true,includeNegative:true});
  const audit=rankSkillCatalog(first,{query:'write a quiet dialogue with subtext',taskType:'write_chapter',writingFacets:['relationship'],includeInactive:true});
  const byGenre=rankSkillCatalog(first,{query:'relationship scene',taskType:'write_chapter',genres:['romance'],includeInactive:true});
  const writerRoute=rankSkillCatalog(first,{query:'quiet dialogue',taskType:'write_chapter',stage:'WRITER',requestedMode:'GENERATE',projectId:'fixture',includeInactive:true});
  const wrongMode=rankSkillCatalog(first,{query:'quiet dialogue',taskType:'write_chapter',stage:'WRITER',requestedMode:'EVALUATE',projectId:'fixture',includeInactive:true});
  const wrongProject=rankSkillCatalog(first,{query:'quiet dialogue',taskType:'write_chapter',stage:'WRITER',requestedMode:'GENERATE',projectId:'other-project',includeInactive:true});
  assert.equal(positive[0].name,'scene-tension','Only ACTIVE skills may be selected for execution routing');
  assert.equal(audit.find((row)=>row.name==='quiet-dialogue')?.status,'DEPRECATED','Deprecated skills remain visible for audit/history');
  assert.ok(byGenre.find((row)=>row.name==='quiet-dialogue')?.reasons.includes('genre:romance'),'Genre routing must be visible in catalog reasons');
  assert.ok(writerRoute.find((row)=>row.name==='quiet-dialogue')?.reasons.includes('stage:WRITER'));
  assert.equal(wrongMode.some((row)=>row.name==='quiet-dialogue'),false,'Mode-incompatible skills must not execute');
  assert.equal(wrongProject.some((row)=>row.name==='quiet-dialogue'),false,'Project-scoped skills must not leak');
  assert.equal(writerRoute.some((row)=>row.name==='novelos-skill-orchestration-guide'),false,'Meta guides must not enter creative execution');
  assert.ok(
    negative.find((row)=>row.name==='quiet-dialogue').score < audit.find((row)=>row.name==='quiet-dialogue').score,
    'Negative triggers must reduce catalog ranking',
  );
  assert.equal(rankSkillCatalog(first,{query:'write an action scene',taskType:'write_chapter'}).some((row)=>row.name==='quiet-dialogue'),false,'Negative triggers exclude skills from execution routing.');

  const legacy={...first,schemaVersion:'1.1',entries:first.entries.map(({languages,genres,compatibleWith,conflictsWith,requires,runtimeStages,allowedStages,supportedModes,capabilityClass,mutationScopes,canModifyProse,canModifyCanon,canCommitState,...row})=>row)};
  await fsp.writeFile(catalogFile,JSON.stringify(legacy,null,2),'utf8');
  const migrated=await buildSkillCatalog(options);
  assert.equal(migrated.schemaVersion,'1.3');
  assert.deepEqual(migrated.entries.find((row)=>row.name==='quiet-dialogue')?.languages,['vi'],'Catalog schema upgrade must rebuild unchanged sidecars');

  console.log(JSON.stringify({ok:true,contract:'skill-catalog-runtime',entries:first.entries.length},null,2));
} finally {
  await fsp.rm(fixtureRoot,{recursive:true,force:true});
}
