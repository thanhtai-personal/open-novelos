import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { resolveRegisteredProjectRoot } from '../project-root.mjs';

function increment(map,key) {
  map.set(key,(map.get(key)??0)+1);
}

function countRows(map,keyName,parseKey=(value)=>value) {
  return [...map.entries()]
    .map(([key,count])=>({[keyName]:parseKey(key),count}))
    .sort((left,right)=>String(left[keyName]).localeCompare(String(right[keyName]),'en'));
}

export function summarizeSkillRoutingTelemetry(contexts,{invalidContexts=0}={}) {
  const skills=new Map();
  let routingCount=0;
  let loadedCount=0;
  for (const context of contexts) {
    const routed=Array.isArray(context?.routedSkills)&&context.routedSkills.length
      ? context.routedSkills
      : (Array.isArray(context?.selectedSkills)?context.selectedSkills:[]).map((selected)=>({...selected,loaded:true}));
    for (const selected of routed) {
      const sourceRef=String(selected?.sourceRef??'').trim();
      if (!sourceRef) continue;
      const skillId=String(selected?.skillId??sourceRef).trim();
      const current=skills.get(skillId)??{
        skillId,sourceRef,routingCount:0,loadedCount:0,versions:new Map(),taskTypes:new Map(),lastRoutedAt:null,
      };
      current.routingCount+=1;
      if (selected.loaded===true) current.loadedCount+=1;
      const version=String(selected?.version??'').trim()||'unknown';
      increment(current.versions,version);
      increment(current.taskTypes,String(context?.taskType??'unknown'));
      const selectedAt=String(context?.createdAt??'').trim();
      if (selectedAt && (!current.lastRoutedAt || selectedAt>current.lastRoutedAt)) current.lastRoutedAt=selectedAt;
      skills.set(skillId,current);
      routingCount+=1;
      if (selected.loaded===true) loadedCount+=1;
    }
  }
  const rows=[...skills.values()].map((row)=>({
    skillId:row.skillId,
    sourceRef:row.sourceRef,
    routingCount:row.routingCount,
    loadedCount:row.loadedCount,
    selectionCount:row.routingCount,
    versions:countRows(row.versions,'version',(value)=>/^\d+$/u.test(value)?Number(value):value),
    taskTypes:countRows(row.taskTypes,'taskType'),
    lastRoutedAt:row.lastRoutedAt,
  })).sort((left,right)=>right.routingCount-left.routingCount||left.sourceRef.localeCompare(right.sourceRef,'en'));
  return {
    schemaVersion:'1.1',
    signal:'local-task-skill-routing',
    contextsScanned:contexts.length,
    invalidContexts,
    routingCount,
    loadedCount,
    selectionCount:routingCount,
    skills:rows,
    interpretation:'routingCount chứng minh local workflow đã route skill; loadedCount cho biết số lần body được hydrate vào context. Cloud usageCount = 0 không đủ để kết luận skill chưa được route.',
  };
}

export async function readSkillRoutingTelemetry({projectRoot}={}) {
  if (!projectRoot) throw new Error('readSkillRoutingTelemetry cần projectRoot.');
  const taskRoot=path.join(projectRoot,'.novelos','runtime','tasks');
  let entries=[];
  try { entries=await fsp.readdir(taskRoot,{withFileTypes:true}); }
  catch (error) {
    if (error?.code==='ENOENT') return summarizeSkillRoutingTelemetry([]);
    throw error;
  }
  const contexts=[];
  let invalidContexts=0;
  for (const entry of entries.sort((left,right)=>left.name.localeCompare(right.name,'en'))) {
    if (!entry.isDirectory()) continue;
    try {
      const content=await fsp.readFile(path.join(taskRoot,entry.name,'context.json'),'utf8');
      contexts.push(JSON.parse(content));
    } catch (error) {
      if (error?.code!=='ENOENT') invalidContexts+=1;
    }
  }
  return summarizeSkillRoutingTelemetry(contexts,{invalidContexts});
}

async function runCli() {
  const here=path.dirname(fileURLToPath(import.meta.url));
  const appRoot=path.resolve(here,'../..');
  const projectArgIndex=process.argv.indexOf('--project-root');
  const projectRoot=projectArgIndex>=0
    ? path.resolve(process.cwd(),process.argv[projectArgIndex+1]??'')
    : process.env.NOVEL_OS_ROOT
      ? path.resolve(process.env.NOVEL_OS_ROOT)
      : resolveRegisteredProjectRoot(appRoot);
  const result=await readSkillRoutingTelemetry({projectRoot});
  process.stdout.write(`${JSON.stringify({...result,projectRoot},null,2)}\n`);
}

if (process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) await runCli();
