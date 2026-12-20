import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSkillCatalog, rankSkillCatalog } from '../../engine/lib/skill-catalog.mjs';
import { composeVietnameseSkillRoute } from '../../engine/lib/vietnamese-skill-runtime.mjs';
import { workflowSkillEntrypoints } from '../../engine/lib/story-runtime.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const skills=path.join(root,'skills');
const load=async(relative)=>fsp.readFile(path.join(root,relative),'utf8');
const worldRef='@novelos/skills/xianxia-world-system-design/SKILL.md';
const powerRef='@novelos/skills/xianxia-power-consistency/SKILL.md';
const specs=[
  ['xianxia-world-system-design','novelos-xianxia-world-system-design',['writer','critic']],
  ['xianxia-power-consistency','novelos-xianxia-power-consistency',['critic']],
];

for (const [slug,name,stages] of specs) {
  const folder='skills/'+slug+'/';
  const body=await load(folder+'SKILL.md');
  const meta=JSON.parse(await load(folder+'skill.index.json'));
  assert.equal(meta.name,name);
  assert.match(body,new RegExp('name: '+name));
  assert.equal(meta.status,'ACTIVE');
  assert.ok(meta.indexing.taskTypes.includes('outline_edit'));
  assert.deepEqual(meta.indexing.runtimeStages,stages);
  assert.equal(meta.indexing.canModifyProse,false);
  assert.equal(meta.indexing.canModifyCanon,false);
  assert.equal(meta.indexing.canCommitState,false);
  assert.equal(meta.indexing.capabilityClass,'SOURCE_SUPPORT');
  assert.deepEqual(meta.indexing.mutationScopes,[]);
  assert.match(body,/NON_CANON|non-canon/u);
  assert.match(body,/Delta|Settle/u);
  assert.match(body,/Provenance/u);
}
const world=await load('skills/xianxia-world-system-design/SKILL.md');
const power=await load('skills/xianxia-power-consistency/SKILL.md');
assert.match(world,/NEEDS_AUTHOR_DECISION/u);
assert.match(power,/mode: DIAGNOSE/u);
assert.match(power,/no_material_issue_found/u);
assert.match(power,/actual prose|actual prose under review/u);

const temp=await fsp.mkdtemp(path.join(os.tmpdir(),'novelos-xianxia-routing-'));
try {
  const sourceFiles=(await fsp.readdir(skills,{withFileTypes:true}))
    .filter((entry)=>entry.isDirectory())
    .map((entry)=>path.join(skills,entry.name,'SKILL.md'));
  const catalog=await buildSkillCatalog({
    force:true, sourceFiles, catalogFile:path.join(temp,'catalog.json'),
    appRoot:root, projectRoot:temp, globalSkillsRoot:skills,
    userSkillsRoot:path.join(root,'user-skills'), projectId:'fixture',
  });
  for (const [slug,name] of specs) {
    const row=catalog.entries.find((item)=>item.name===name);
    assert.ok(row,'skill missing from catalog: '+slug);
    assert.equal(row.canModifyCanon,false);
    assert.equal(row.canCommitState,false);
    assert.equal(row.canModifyProse,false);
    assert.equal(row.scope,'SYSTEM');
  }
  const designs=rankSkillCatalog(catalog,{taskType:'outline_edit',query:'thiết kế hệ thống tu luyện cảnh giới',writingFacets:['worldbuilding','cultivation'],genres:['xianxia']});
  const worlds=designs.find((item)=>item.name==='novelos-xianxia-world-system-design');
  assert.ok(worlds?.taskTypeMatch && worlds?.reasons.some((reason)=>reason.startsWith('facet:')));
  const diagnosis=rankSkillCatalog(catalog,{taskType:'writing_feedback',query:'kiểm tra chiến lực giao đấu',writingFacets:['combat','power_consistency'],genres:['xianxia'],stage:'critic',requestedMode:'DIAGNOSE'});
  assert.ok(diagnosis.some((item)=>item.name==='novelos-xianxia-power-consistency'));
  assert.equal(rankSkillCatalog(catalog,{taskType:'write_chapter',query:'battle',stage:'writer',requestedMode:'GENERATE'}).some((item)=>item.name==='novelos-xianxia-power-consistency'),false);
  assert.equal(rankSkillCatalog(catalog,{taskType:'prose_revise',stage:'reviser',requestedMode:'REWRITE'}).some((item)=>item.name==='novelos-xianxia-power-consistency'),false);
} finally {
  await fsp.rm(temp,{recursive:true,force:true});
}

const xianxia=composeVietnameseSkillRoute({taskType:'write_chapter',primaryGenre:'xianxia',writingFacets:['worldbuilding','combat']});
const other=composeVietnameseSkillRoute({taskType:'write_chapter',primaryGenre:'mystery',writingFacets:['combat']});
const xianxiaWorld=xianxia.capabilities.find((row)=>row.sourceRef===worldRef);
const xianxiaPower=xianxia.capabilities.find((row)=>row.sourceRef===powerRef);
assert.deepEqual(xianxiaWorld?.stages,['writer']);
assert.deepEqual(xianxiaPower?.stages,['critic']);
assert.ok(!other.capabilities.some((row)=>[worldRef,powerRef].includes(row.sourceRef)));
assert.ok(!composeVietnameseSkillRoute({taskType:'prose_revise',primaryGenre:'xianxia',writingFacets:['combat']}).capabilities.some((row)=>row.sourceRef===powerRef));
assert.ok(!workflowSkillEntrypoints('write_chapter',{primaryGenre:'xianxia',writingFacets:['combat']}).includes(worldRef),'world design must be opt-in by facet');
assert.ok(workflowSkillEntrypoints('write_chapter',{primaryGenre:'xianxia',writingFacets:['combat']}).includes(powerRef));

const generator=await load('scripts/skills/generate-vietnamese-writing-skills.mjs');
const xianxiaSkill=await load('skills/genre-xianxia-vi/SKILL.md');
const xianxiaIndex=JSON.parse(await load('skills/genre-xianxia-vi/skill.index.json'));
assert.ok(generator.includes("const xianxiaOverlay=genre==='xianxia'"));
assert.ok(generator.includes('version:genre===\'xianxia\'?3:2'));
assert.match(xianxiaSkill,/Tiên hiệp — nhịp kể và khí chất/u);
assert.equal(xianxiaIndex.version,3);
assert.deepEqual(xianxiaIndex.indexing.referenceFiles, [
  'lexicon.yml', 'register.yml', 'pronouns.yml', 'imagery.yml', 'verbs.yml',
  'dialogue.yml', 'cliches.yml', 'avoid.yml', 'examples.md', 'tests.yml',
]);
assert.ok(generator.includes("'skills/genre-xianxia-vi/skill.index.json'"));
for (const referenceFile of xianxiaIndex.indexing.referenceFiles) {
  await fsp.access(path.join(root, 'skills', 'genre-xianxia-vi', referenceFile));
}
for (const owner of ['skills/outline-engineering/SKILL.md','skills/fiction-critic/SKILL.md']) {
  const body=await load(owner);
  assert.ok(body.includes(powerRef));
}
const provenance=await load('docs/writing-intelligence/XIANXIA_SKILL_PROVENANCE.md');
assert.match(provenance,/research|nghiên cứu|Research/u);
assert.match(provenance,/MIT/u);
assert.match(provenance,/no third-party|no text|no copied/u);

console.log(JSON.stringify({ok:true,contract:'xianxia-skill-augmentation',skills:specs.length,routing:'facet-scoped',authority:'read-only'},null,2));
