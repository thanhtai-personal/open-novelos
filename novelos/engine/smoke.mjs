#!/usr/bin/env node
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ROOT, RUNTIME, applyPatch, buildIndex, createContext, createJob, createSnapshot,
  deterministicAudit, fileHash, listJobs, moveJob, patchDryRun, restoreSnapshot,
  safeResolve, statusReport, validateFile, writeJson
} from '@novelos/root/engine/lib/core.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REQUIRED_SKILLS = ['codex-story-os'];

async function validateSkillManifests(){
  for(const name of REQUIRED_SKILLS){
    const file=path.join(ROOT,'.agents','skills',name,'SKILL.md');
    if(!fs.existsSync(file))throw new Error(`Missing skill: ${name}`);
    const content=await fsp.readFile(file,'utf8');
    const match=content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
    if(!match)throw new Error(`Missing YAML front matter: ${name}`);
    const header=match[1];
    if(!new RegExp(`^name:\\s*${name}\\s*$`,'m').test(header))throw new Error(`Invalid skill name: ${name}`);
    const description=header.match(/^description:\s*["']?(.+?)["']?\s*$/m)?.[1]?.trim();
    if(!description)throw new Error(`Missing skill description: ${name}`);
  }
  return REQUIRED_SKILLS.length;
}

const results=[];
async function check(name,fn){try{const value=await fn();results.push({name,ok:true,value});}catch(error){results.push({name,ok:false,error:error.message});}}

await fsp.mkdir(path.join(RUNTIME,'cache','smoke'),{recursive:true});
const fixtureTarget=path.join(RUNTIME,'cache','smoke','fixture-plan.json');
await fsp.copyFile(path.join(HERE,'fixtures','fixture-plan.json'),fixtureTarget);
await check('skill manifests',()=>validateSkillManifests());
await check('index',()=>buildIndex({force:true}));
await check('context',()=>createContext({task:'write_chapter',chapter:'chapter-0001',query:'Thiên Nam Đạo Viện Lạc Tam Sơn'}));
await check('plan validation',()=>validateFile('.novelos/cache/smoke/fixture-plan.json','plan'));
await check('deterministic audit',()=>deterministicAudit());
const target=path.join(RUNTIME,'cache','smoke','target.md'); await fsp.writeFile(target,'before\n','utf8');
let snapshot;
await check('snapshot',async()=>snapshot=await createSnapshot({name:'smoke-before-patch',files:['.novelos/cache/smoke/target.md']}));
const patchFile=path.join(RUNTIME,'cache','smoke','patch.json');
await writeJson(patchFile,{schemaVersion:'1.0',id:'patch-smoke',status:'pending',targetFile:'.novelos/cache/smoke/target.md',targetHash:await fileHash(target),sourceChapter:'chapter-0001',reason:'smoke',impact:[],risks:[],diff:'',proposedContent:'after\n',createdAt:new Date().toISOString(),approvedAt:null,appliedAt:null});
await check('patch dry-run',()=>patchDryRun('.novelos/cache/smoke/patch.json'));
await check('patch apply',()=>applyPatch('.novelos/cache/smoke/patch.json',{approved:true}));
await check('restore dry-run',()=>restoreSnapshot({id:snapshot.id,dryRun:true}));
let job;
await check('job create',async()=>job=await createJob({type:'status',title:'Smoke job'}));
await check('job running',()=>moveJob(job.id,'running'));
await check('job completed',()=>moveJob(job.id,'completed',{result:{smoke:true}}));
await check('jobs list',()=>listJobs());
await check('path traversal blocked',async()=>{let blocked=false;try{safeResolve('../escape.md')}catch{blocked=true}if(!blocked)throw new Error('Path traversal was not blocked');return true;});
await check('report',()=>statusReport());

const failed=results.filter((x)=>!x.ok);
console.log(JSON.stringify({ok:failed.length===0,results},null,2));
if(failed.length)process.exitCode=1;
