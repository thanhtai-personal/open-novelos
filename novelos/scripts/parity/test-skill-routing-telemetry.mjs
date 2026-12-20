import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import {
  readSkillRoutingTelemetry,
  summarizeSkillRoutingTelemetry,
} from '../skills/report-skill-routing-telemetry.mjs';

const contexts=[
  {
    taskId:'write-1',taskType:'write_chapter',createdAt:'2026-09-19T01:00:00.000Z',
    routedSkills:[
      {skillId:'scene',sourceRef:'@novelos/skills/scene-beat-planning/SKILL.md',version:1,loaded:false},
      {skillId:'writer',sourceRef:'@novelos/skills/novel-writing/SKILL.md',version:2,loaded:true},
      {skillId:'critic',sourceRef:'@novelos/skills/fiction-critic/SKILL.md',version:1,loaded:false},
    ],
    selectedSkills:[
      {skillId:'writer',sourceRef:'@novelos/skills/novel-writing/SKILL.md',version:2},
    ],
  },
  {
    taskId:'revise-1',taskType:'prose_revise',createdAt:'2026-09-19T02:00:00.000Z',
    routedSkills:[
      {skillId:'reviser',sourceRef:'@novelos/skills/prose-editing-rewrite/SKILL.md',version:2,loaded:true},
      {skillId:'vietnamese',sourceRef:'@novelos/skills/vietnamese-native-prose/SKILL.md',version:2,loaded:true},
    ],
    selectedSkills:[],
  },
];

const summary=summarizeSkillRoutingTelemetry(contexts);
assert.equal(summary.contextsScanned,2);
assert.equal(summary.routingCount,5);
assert.equal(summary.loadedCount,3);
assert.match(summary.interpretation,/usageCount.*không/iu);
const writer=summary.skills.find((row)=>row.skillId==='writer');
assert.equal(writer.routingCount,1);
assert.equal(writer.loadedCount,1);
assert.deepEqual(writer.versions,[{version:2,count:1}]);
assert.deepEqual(writer.taskTypes,[{taskType:'write_chapter',count:1}]);

const fixtureRoot=await fsp.mkdtemp(path.join(os.tmpdir(),'novelos-skill-routing-'));
try {
  const taskRoot=path.join(fixtureRoot,'.novelos','runtime','tasks');
  await Promise.all(contexts.map(async (context)=>{
    const directory=path.join(taskRoot,context.taskId);
    await fsp.mkdir(directory,{recursive:true});
    await fsp.writeFile(path.join(directory,'context.json'),JSON.stringify(context),'utf8');
  }));
  await fsp.mkdir(path.join(taskRoot,'broken'),{recursive:true});
  await fsp.writeFile(path.join(taskRoot,'broken','context.json'),'{invalid','utf8');

  const fromDisk=await readSkillRoutingTelemetry({projectRoot:fixtureRoot});
  assert.equal(fromDisk.contextsScanned,2);
  assert.equal(fromDisk.invalidContexts,1);
  assert.equal(fromDisk.routingCount,5);
  assert.equal(fromDisk.loadedCount,3);
} finally {
  await fsp.rm(fixtureRoot,{recursive:true,force:true});
}

console.log(JSON.stringify({ok:true,contract:'skill-routing-telemetry'},null,2));
