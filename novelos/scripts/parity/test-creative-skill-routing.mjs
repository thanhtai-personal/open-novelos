import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildSkillCatalog, rankSkillCatalog } from '../../engine/lib/skill-catalog.mjs';
import { workflowSkillBodies, workflowSkillEntrypoints } from '../../engine/lib/story-runtime.mjs';

const scriptDir=path.dirname(fileURLToPath(import.meta.url));
const appRoot=path.resolve(scriptDir,'../..');
const skillsRoot=path.join(appRoot,'skills');
const paths={
  scene:'@novelos/skills/scene-beat-planning/SKILL.md',
  writer:'@novelos/skills/novel-writing/SKILL.md',
  critic:'@novelos/skills/fiction-critic/SKILL.md',
  reviser:'@novelos/skills/prose-editing-rewrite/SKILL.md',
  vietnamese:'@novelos/skills/vietnamese-native-prose/SKILL.md',
  evaluation:'@novelos/skills/writing-evaluation-memory/SKILL.md',
  proseCore:'@novelos/skills/novelos-vietnamese-prose-core/SKILL.md',
  wordChoice:'@novelos/skills/novelos-vietnamese-word-choice/SKILL.md',
  translationese:'@novelos/skills/novelos-translationese-cleaner-vi/SKILL.md',
  characterVoice:'@novelos/skills/novelos-character-voice-vi/SKILL.md',
  cliche:'@novelos/skills/novelos-cliche-detector-vi/SKILL.md',
};

const writeEntrypoints=workflowSkillEntrypoints('write_chapter');
for (const sourceRef of [paths.scene,paths.writer,paths.critic,paths.reviser,paths.vietnamese,paths.evaluation]) {
  assert.ok(writeEntrypoints.includes(sourceRef),`write_chapter thiếu ${sourceRef}`);
}
for (const sourceRef of [paths.reviser,paths.vietnamese]) assert.ok(workflowSkillEntrypoints('prose_revise').includes(sourceRef));
for (const sourceRef of [paths.critic,paths.evaluation]) assert.ok(workflowSkillEntrypoints('writing_feedback').includes(sourceRef));
assert.deepEqual(workflowSkillEntrypoints('outline_edit'),[]);
assert.deepEqual(workflowSkillBodies('write_chapter'),[paths.writer]);
assert.deepEqual(workflowSkillBodies('prose_revise'),[paths.reviser]);
assert.deepEqual(workflowSkillBodies('writing_feedback'),[paths.critic]);
assert.deepEqual(workflowSkillBodies('outline_edit'),[]);

const fixtureRoot=await fsp.mkdtemp(path.join(os.tmpdir(),'novelos-creative-skill-routing-'));
try {
  const sourceFiles=(await fsp.readdir(skillsRoot,{withFileTypes:true}))
    .filter((entry)=>entry.isDirectory())
    .map((entry)=>path.join(skillsRoot,entry.name,'SKILL.md'));
  const catalog=await buildSkillCatalog({
    force:true,
    sourceFiles,
    catalogFile:path.join(fixtureRoot,'skill-catalog.json'),
    appRoot,
    projectRoot:fixtureRoot,
    globalSkillsRoot:skillsRoot,
    userSkillsRoot:path.join(appRoot,'user-skills'),
    projectId:'fixture',
  });
  const writeNames=new Set(rankSkillCatalog(catalog,{
    query:'viết chương truyện tiếng Việt với scene plan và đánh giá prose',
    taskType:'write_chapter',
    writingFacets:['vietnamese'],
  }).map((row)=>row.name));
  for (const name of [
    'novelos-scene-beat-planning','novelos-novel-writing','novelos-fiction-critic',
    'novelos-prose-editing-rewrite','novelos-vietnamese-native-prose','novelos-writing-evaluation-memory',
  ]) assert.ok(writeNames.has(name),`write_chapter không route ${name}`);
  const guide=catalog.entries.find((row)=>row.name==='novelos-skill-orchestration-guide');
  assert.deepEqual(guide.taskTypes,['skill_update'],'Guide only routes for skill administration');
  assert.equal(workflowSkillEntrypoints('write_chapter').includes(guide.entrypoint),false);

  const technicalNames=new Set(rankSkillCatalog(catalog,{
    query:'technical request bằng tiếng Việt',taskType:'research_lookup',
  }).map((row)=>row.name));
  assert.equal(technicalNames.has('novelos-vietnamese-native-prose'),false);
} finally {
  await fsp.rm(fixtureRoot,{recursive:true,force:true});
}

console.log(JSON.stringify({ok:true,contract:'creative-skill-routing'},null,2));
