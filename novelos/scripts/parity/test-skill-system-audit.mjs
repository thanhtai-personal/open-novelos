import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditSkillSystem } from '../skills/audit-skill-system.mjs';
import { resolveRegisteredProjectRoot } from '../project-root.mjs';

const scriptDir=path.dirname(fileURLToPath(import.meta.url));
const appRoot=path.resolve(scriptDir,'../..');
const projectRoot=resolveRegisteredProjectRoot(appRoot);
const fixtureRoot=await fsp.mkdtemp(path.join(os.tmpdir(),'novelos-skill-audit-'));

try {
  const fixtureApp=path.join(fixtureRoot,'app');
  const fixtureProject=path.join(fixtureRoot,'project');
  await fsp.mkdir(path.join(fixtureApp,'skills','leaky','references'),{recursive:true});
  await fsp.mkdir(path.join(fixtureApp,'user-skills','broken-user'),{recursive:true});
  await fsp.mkdir(path.join(fixtureProject,'.agents','skills','good-agent'),{recursive:true});
  await fsp.mkdir(path.join(fixtureProject,'skills','gpt-bad'),{recursive:true});
  await fsp.mkdir(path.join(fixtureProject,'skills','gpt-bad-duplicate'),{recursive:true});
  await fsp.mkdir(path.join(fixtureProject,'skills','unindexed'),{recursive:true});
  await fsp.mkdir(path.join(fixtureProject,'skills','orphan'),{recursive:true});
  await fsp.writeFile(path.join(fixtureApp,'skills','leaky','SKILL.md'),`---\nname: leaky\ndescription: Test fixture.\n---\n\n# Leaky\n\nDùng cho Tam Sơn. Đọc \`references/missing.md\`.\n`,'utf8');
  await fsp.writeFile(path.join(fixtureApp,'user-skills','broken-user','SKILL.md'),'# Missing frontmatter\n','utf8');
  await fsp.writeFile(path.join(fixtureProject,'.agents','skills','good-agent','SKILL.md'),`---\nname: good-agent\ndescription: Valid fixture.\n---\n\n# Good\n`,'utf8');
  await fsp.writeFile(path.join(fixtureProject,'skills','gpt-bad','SKILL.md'),`---\nname: gpt-bad\ndescription: Invalid managed fixture.\n---\n\n# Bad\n`,'utf8');
  await fsp.writeFile(path.join(fixtureProject,'skills','gpt-bad','skill.index.json'),JSON.stringify({
    name:'wrong-name',scope:'SYSTEM',indexing:{category:'not-real',keywords:'wrong',taskTypes:[]},
  }),'utf8');
  await fsp.writeFile(path.join(fixtureProject,'skills','gpt-bad-duplicate','SKILL.md'),`---\nname: gpt-bad\ndescription: Duplicate fixture.\n---\n\n# Duplicate\n`,'utf8');
  await fsp.writeFile(path.join(fixtureProject,'skills','gpt-bad-duplicate','skill.index.json'),JSON.stringify({
    name:'gpt-bad',indexing:{category:'supporting',keywords:[],taskTypes:[]},
  }),'utf8');
  await fsp.writeFile(path.join(fixtureProject,'skills','unindexed','SKILL.md'),`---\nname: unindexed\ndescription: Missing sidecar.\n---\n\n# Missing\n`,'utf8');
  await fsp.writeFile(path.join(fixtureProject,'skills','orphan','skill.index.json'),'{}','utf8');

  const fixture=await auditSkillSystem({appRoot:fixtureApp,projectRoot:fixtureProject});
  const codes=new Set(fixture.issues.map((issue)=>issue.code));
  assert.ok(codes.has('MISSING_FRONTMATTER'));
  assert.ok(codes.has('BROKEN_REFERENCE'));
  assert.ok(codes.has('PROJECT_LEAK_IN_GLOBAL_SKILL'));
  assert.ok(codes.has('MISSING_USER_SKILL_INDEX'));
  assert.ok(codes.has('PROJECT_SKILL_INDEX_NAME_MISMATCH'));
  assert.ok(codes.has('INVALID_PROJECT_SKILL_INDEX'));
  assert.ok(codes.has('PROJECT_SKILL_SCOPE_LEAK'));
  assert.ok(codes.has('DUPLICATE_SKILL_NAME'));
  assert.ok(codes.has('MISSING_PROJECT_SKILL_INDEX'));
  assert.ok(codes.has('ORPHAN_PROJECT_SKILL_INDEX'));

  const current=await auditSkillSystem({appRoot,projectRoot});
  assert.deepEqual(current.issues,[],`Skill system hiện hành còn lỗi:\n${current.issues.map((issue)=>`- ${issue.code}: ${issue.path}`).join('\n')}`);
  console.log(JSON.stringify({ok:true,contract:'skill-system-audit',skills:current.skills.length},null,2));
} finally {
  await fsp.rm(fixtureRoot,{recursive:true,force:true});
}
