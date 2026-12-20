import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveRegisteredProjectRoot } from '../project-root.mjs';

const scriptDir=path.dirname(fileURLToPath(import.meta.url));
const appRoot=path.resolve(scriptDir,'../..');
const projectRoot=resolveRegisteredProjectRoot(appRoot);
process.env.NOVEL_OS_APP_ROOT=appRoot;
process.env.NOVEL_OS_ROOT=projectRoot;

const { prepareStoryTask }=await import('../../engine/lib/story-runtime.mjs');
const result=await prepareStoryTask({
  task:'auto',
  query:'Đọc bug.txt và kiểm tra sửa lại hệ thống skill cả source NovelOS và Demo Story',
});

assert.equal(result.taskType,'skill_update','Yêu cầu audit/sửa skill phải có task type riêng, không rơi vào audit canon');
assert.equal(result.status,'ready');
assert.deepEqual(result.writingFacets,[],'Task bảo trì skill không được suy facet viết truyện từ context ngẫu nhiên');

const contextPath=path.join(projectRoot,result.contextFile);
const context=JSON.parse(await fsp.readFile(path.join(path.dirname(contextPath),'context.json'),'utf8'));
const selectedPaths=new Set(context.selectedSections.map((row)=>row.path));
const requiredEntrypoints=[
  '@novelos/skills/project-source-management/SKILL.md',
  'skills/SKILL.md',
];
for (const entrypoint of requiredEntrypoints) {
  assert.ok(selectedPaths.has(entrypoint),`Context bảo trì skill thiếu entrypoint: ${entrypoint}`);
}
assert.ok(context.selectedSkills.length<=6,'Task skill_update phải tôn trọng maxSkillBodies=6');
for (const skill of context.selectedSkills) {
  assert.ok(skill.skillId && skill.scope && skill.sourceRef && skill.sourceHash,'Skill trace thiếu provenance');
  assert.ok(Number.isFinite(skill.score) && Array.isArray(skill.reasons),'Skill trace thiếu score/reasons');
}
const catalog=JSON.parse(await fsp.readFile(path.join(projectRoot,'.novelos','indexes','skill-catalog.json'),'utf8'));
const storyIndex=JSON.parse(await fsp.readFile(path.join(projectRoot,'.novelos','indexes','story-section-index.json'),'utf8'));
const catalogSections=storyIndex.sections.filter((row)=>row.skillCatalogOnly===true);
assert.equal(catalogSections.length,catalog.entries.length,'Mỗi skill chỉ được chiếu thành một catalog capsule trong generic index');
assert.ok(catalogSections.every((row)=>!row.text.includes('\n## ')),'Generic story index không được giữ nguyên skill body');

const allowedPath=(source)=>source==='AGENTS.md'
  || source==='DEMO_STORY_MASTER_SOURCE_FIRST_PROMPT.md'
  || source.startsWith('.agents/skills/')
  || source.startsWith('skills/')
  || source.startsWith('@novelos/skills/')
  || source.startsWith('@novelos/user-skills/');
for (const source of Object.keys(context.sourceHashes)) {
  assert.ok(allowedPath(source),`Task bảo trì skill bị nhiễm story source: ${source}`);
}
assert.ok(context.contextChars < 30000,`Context bảo trì skill quá lớn: ${context.contextChars}`);

const outlineResult=await prepareStoryTask({
  task:'outline_edit',
  query:'Lập dàn ý một arc Hư Giới có Hư Vực và Vực Chủ',
});
const outlineContextPath=path.join(projectRoot,outlineResult.contextFile);
const outlineContext=JSON.parse(await fsp.readFile(path.join(path.dirname(outlineContextPath),'context.json'),'utf8'));
const outlineSelectedPaths=new Set(outlineContext.selectedSections.map((row)=>row.path));
assert.ok(
  outlineSelectedPaths.has('skills/outline-engineering/SKILL.md'),
  'Context dàn ý phải pin project outline adapter',
);
assert.ok(
  outlineSelectedPaths.has('@novelos/skills/outline-engineering/references/recognizable-plot-prose-study-protocol.md'),
  'Context dàn ý dùng casebook phải pin protocol nghiên cứu tình tiết/văn phong',
);
assert.ok(
  outlineSelectedPaths.has('@novelos/skills/outline-engineering/references/comparative-casebook-void-rule-worlds.md'),
  'Context dàn ý Hư Giới phải retrieve đúng casebook dị luật/Hư',
);
assert.ok(
  [...outlineSelectedPaths].every((source)=>!source.startsWith('@novelos/user-skills/')),
  'Project đã khóa user skills nhưng context dàn ý vẫn retrieve user skill',
);

const livingOutlineResult=await prepareStoryTask({
  task:'outline_edit',
  query:'Living Outline: khám phá 3–5 causal futures khác nhau rồi so sánh route cho arc kế tiếp',
});
const livingOutlineContextPath=path.join(projectRoot,livingOutlineResult.contextFile);
const livingOutlineContext=JSON.parse(await fsp.readFile(path.join(path.dirname(livingOutlineContextPath),'context.json'),'utf8'));
const livingOutlineSelectedPaths=new Set(livingOutlineContext.selectedSections.map((row)=>row.path));
assert.ok(
  livingOutlineSelectedPaths.has('@novelos/skills/living-outline-generation/SKILL.md'),
  'Context khám phá future phải pin global Living Outline Generation',
);
assert.ok(
  livingOutlineSelectedPaths.has('skills/novelos-living-outline-generation/SKILL.md'),
  'Context khám phá future phải pin project Living Outline adapter',
);
assert.ok(
  livingOutlineSelectedPaths.has('@novelos/skills/outline-engineering/SKILL.md'),
  'Context khám phá future vẫn cần handoff contract của Outline Engineering',
);

const trueWorldResult=await prepareStoryTask({
  task:'outline_edit',
  query:'Lập dàn ý đời sống Chân Giới trong đạo viện và tông môn',
});
const trueWorldContextPath=path.join(projectRoot,trueWorldResult.contextFile);
const trueWorldContext=JSON.parse(await fsp.readFile(path.join(path.dirname(trueWorldContextPath),'context.json'),'utf8'));
const trueWorldSelectedPaths=new Set(trueWorldContext.selectedSections.map((row)=>row.path));
assert.ok(
  trueWorldSelectedPaths.has('@novelos/skills/outline-engineering/references/comparative-casebook-cultivation-civilizations.md'),
  'Context dàn ý Chân Giới phải retrieve casebook văn minh tu chân',
);

const primordialResult=await prepareStoryTask({
  task:'outline_edit',
  query:'Lập dàn ý Hỗn Nguyên theo Tiên Chủng và đại kỷ nguyên',
});
const primordialContextPath=path.join(projectRoot,primordialResult.contextFile);
const primordialContext=JSON.parse(await fsp.readFile(path.join(path.dirname(primordialContextPath),'context.json'),'utf8'));
const primordialSelectedPaths=new Set(primordialContext.selectedSections.map((row)=>row.path));
assert.ok(
  primordialSelectedPaths.has('@novelos/skills/outline-engineering/references/comparative-casebook-primordial-cosmologies.md'),
  'Context dàn ý Hỗn Nguyên/Tiên Chủng phải retrieve casebook đại hệ thế giới',
);

console.log(JSON.stringify({
  ok:true,
  contract:'skill-task-context',
  taskId:result.taskId,
  contextChars:context.contextChars,
  selectedPaths:[...selectedPaths],
  outlineTaskId:outlineResult.taskId,
  outlineSelectedPaths:[...outlineSelectedPaths],
  livingOutlineTaskId:livingOutlineResult.taskId,
  livingOutlineSelectedPaths:[...livingOutlineSelectedPaths],
  trueWorldTaskId:trueWorldResult.taskId,
  primordialTaskId:primordialResult.taskId,
},null,2));
