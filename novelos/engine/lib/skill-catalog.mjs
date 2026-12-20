import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

import {
  APP_ROOT, GLOBAL_SKILLS_ROOT, ROOT, RUNTIME, USER_SKILLS_ROOT,
  atomicWrite, nowIso, sha256, tokenize,
} from '@novelos/root/engine/lib/core.mjs';
import { normalizeVietnameseSkillMetadata } from '@novelos/root/engine/lib/vietnamese-skill-runtime.mjs';

const ALLOWED_CATEGORIES=new Set([
  'writing-rule','writing-craft','writing-genre','writing-example','writing-contrast',
  'writing-anti-pattern','writing-rubric','style','governance','supporting',
  'ARC_OUTLINE','CHAPTER_OUTLINE','CHAPTER_WRITING','CONTINUITY','CRITIQUE','IDEATION',
  'POV','REVISION','SCENE_WRITING','STYLE','XIANXIA_AUTHENTICITY',
]);
const ACTIVE_SKILL_STATUS='ACTIVE';
const AUDIT_ONLY_SKILL_STATUSES=new Set(['DEPRECATED','ARCHIVED']);

function skillStatus(value) {
  const status=String(value??ACTIVE_SKILL_STATUS).trim().toUpperCase();
  return status===ACTIVE_SKILL_STATUS || AUDIT_ONLY_SKILL_STATUSES.has(status)
    ? status
    : ACTIVE_SKILL_STATUS;
}

function within(root,file) {
  if (!root) return false;
  const relative=path.relative(root,file);
  return relative==='' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function forward(value) {
  return String(value??'').split(path.sep).join('/');
}

function parseFrontmatter(content) {
  const match=String(content??'').match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return {};
  const field=(name)=>{
    const value=match[1].match(new RegExp(`^${name}:\\s*(.+?)\\s*$`,'m'))?.[1]?.trim()??'';
    return value.replace(/^(["'])(.*)\1$/,'$2');
  };
  return {name:field('name'),description:field('description'),version:field('version')};
}

function stringList(value,limit=80) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((item)=>String(item??'').trim()).filter(Boolean))].slice(0,limit);
}

function defaultCategory(entrypoint) {
  if (entrypoint==='skills/SKILL.md' || entrypoint.startsWith('.agents/skills/')) return 'governance';
  if (/\/(?:novel-writing|outline-engineering|living-outline-generation)\/SKILL\.md$/.test(entrypoint)) return 'writing-rule';
  if (entrypoint.includes('project-source-management')) return 'governance';
  return 'writing-craft';
}

function sourceIdentity(file,{appRoot,projectRoot,globalSkillsRoot,userSkillsRoot,projectId}) {
  if (within(globalSkillsRoot,file)) return {
    scope:'SYSTEM',source:'novelos',entrypoint:`@novelos/skills/${forward(path.relative(globalSkillsRoot,file))}`,
  };
  if (within(userSkillsRoot,file)) return {
    scope:'USER',source:'workspace',entrypoint:`@novelos/user-skills/${forward(path.relative(userSkillsRoot,file))}`,
  };
  if (within(projectRoot,file)) return {
    scope:'PROJECT',source:projectId??path.basename(projectRoot),entrypoint:forward(path.relative(projectRoot,file)),
  };
  if (within(appRoot,file)) return {
    scope:'SYSTEM',source:'novelos',entrypoint:`@novelos/${forward(path.relative(appRoot,file))}`,
  };
  return null;
}

function isSkillEntrypointFile(file,options) {
  if (path.basename(file).toLowerCase()!=='skill.md') return false;
  if (within(options.globalSkillsRoot,file) || within(options.userSkillsRoot,file)) return true;
  if (!within(options.projectRoot,file)) return false;
  const relative=forward(path.relative(options.projectRoot,file));
  return relative==='skills/SKILL.md'
    || /^skills\/[^/]+\/SKILL\.md$/i.test(relative)
    || /^\.agents\/skills\/[^/]+\/SKILL\.md$/i.test(relative);
}

async function optionalJson(file) {
  if (!fs.existsSync(file)) return null;
  try { return JSON.parse(await fsp.readFile(file,'utf8')); }
  catch { return null; }
}

async function statProjection(file) {
  if (!fs.existsSync(file)) return {bytes:null,mtimeMs:null};
  const stat=await fsp.stat(file);
  return {bytes:stat.size,mtimeMs:stat.mtimeMs};
}

function unchanged(row,bodyStat,indexStat) {
  return row
    && typeof row.status==='string'
    && Number(row.bodyBytes)===bodyStat.bytes
    && Math.abs(Number(row.bodyMtimeMs)-bodyStat.mtimeMs)<=1
    && (row.metadataBytes??null)===indexStat.bytes
    && (row.metadataMtimeMs??null)===indexStat.mtimeMs;
}

async function buildRow(file,options,previous,force) {
  const identity=sourceIdentity(file,options);
  if (!identity) return null;
  const indexFile=path.join(path.dirname(file),'skill.index.json');
  const [bodyStat,indexStat]=await Promise.all([statProjection(file),statProjection(indexFile)]);
  if (!force && unchanged(previous,bodyStat,indexStat)) return previous;

  const [content,sidecar]=await Promise.all([fsp.readFile(file,'utf8'),optionalJson(indexFile)]);
  const meta=parseFrontmatter(content);
  const indexing=sidecar?.indexing && typeof sidecar.indexing==='object' ? sidecar.indexing : {};
  const name=String(sidecar?.name??meta.name??path.basename(path.dirname(file))).trim();
  const description=String(meta.description??'').trim();
  const category=ALLOWED_CATEGORIES.has(String(indexing.category))
    ? String(indexing.category)
    : defaultCategory(identity.entrypoint);
  const keywords=stringList(indexing.keywords);
  const triggerPhrases=stringList(indexing.triggerPhrases,40);
  const negativeTriggers=stringList(indexing.negativeTriggers,40);
  const taskTypes=stringList(indexing.taskTypes,30);
  const writingFacets=stringList(indexing.writingFacets,40);
  const capability=normalizeVietnameseSkillMetadata(indexing);
  const fallbackKeywords=tokenize(`${name} ${description} ${identity.entrypoint}`).slice(0,80);
  const sourceHash=sha256(content);
  const retrievalHash=sha256(JSON.stringify({name,description,category,keywords,triggerPhrases,negativeTriggers,taskTypes,writingFacets,...capability}));
  return {
    skillId:sha256(`${identity.scope}:${identity.source}:${identity.entrypoint}`).slice(0,24),
    ...identity,name,description,category,
    keywords:keywords.length?keywords:fallbackKeywords,
    triggerPhrases,negativeTriggers,taskTypes,writingFacets,...capability,
    priority:Number.isFinite(Number(indexing.priority))?Number(indexing.priority):identity.scope==='SYSTEM'?80:identity.scope==='PROJECT'?70:60,
    version:sidecar?.version??(meta.version||1),
    status:skillStatus(sidecar?.status ?? indexing.status),
    sourceHash,retrievalHash,
    bodyBytes:bodyStat.bytes,bodyMtimeMs:bodyStat.mtimeMs,
    metadataBytes:indexStat.bytes,metadataMtimeMs:indexStat.mtimeMs,
  };
}

export async function buildSkillCatalog({
  force=false,
  sourceFiles=[],
  catalogFile=path.join(RUNTIME,'indexes','skill-catalog.json'),
  appRoot=APP_ROOT,
  projectRoot=ROOT,
  globalSkillsRoot=GLOBAL_SKILLS_ROOT,
  userSkillsRoot=USER_SKILLS_ROOT,
  projectId=null,
}={}) {
  const options={appRoot,projectRoot,globalSkillsRoot,userSkillsRoot,projectId};
  const existing=await optionalJson(catalogFile);
  const schemaUpgrade=existing?.schemaVersion!=='1.3';
  const previousByPath=new Map((existing?.entries??[]).map((row)=>[row.entrypoint,row]));
  const candidates=sourceFiles.filter((file)=>isSkillEntrypointFile(file,options));
  const entries=[];
  for (const file of candidates) {
    const identity=sourceIdentity(file,options);
    const row=await buildRow(file,options,previousByPath.get(identity?.entrypoint),force||schemaUpgrade);
    if (row) entries.push(row);
  }
  entries.sort((a,b)=>a.entrypoint.localeCompare(b.entrypoint,'en'));
  const fingerprint=sha256(JSON.stringify(entries.map((row)=>({
    entrypoint:row.entrypoint,sourceHash:row.sourceHash,retrievalHash:row.retrievalHash,version:row.version,status:row.status,
  }))));
  if (!force && existing?.schemaVersion==='1.3' && existing.fingerprint===fingerprint) return existing;
  const catalog={schemaVersion:'1.3',generatedAt:nowIso(),projectId,entryCount:entries.length,fingerprint,entries};
  await atomicWrite(catalogFile,`${JSON.stringify(catalog,null,2)}\n`);
  return catalog;
}

function normalized(value) {
  return String(value??'').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
}

function phraseMatches(phrase,queryTokens) {
  const phraseTokens=tokenize(normalized(phrase));
  return phraseTokens.length>0 && phraseTokens.every((token)=>queryTokens.has(token));
}

export function rankSkillCatalog(catalog,{query='',taskType='',writingFacets=[],genres=[],stage='',requestedMode='',projectId='',limit=null,includeInactive=false,includeNegative=false}={}) {
  const queryTokens=new Set(tokenize(normalized(query)));
  const facets=new Set(writingFacets.map(normalized));
  const requestedGenres=new Set(genres.map(normalized));
  const requiredStage=String(stage).trim().toUpperCase();
  const requiredMode=String(requestedMode).trim().toUpperCase();
  const ranked=(catalog?.entries??[])
    .filter((row)=>includeInactive || skillStatus(row.status)===ACTIVE_SKILL_STATUS)
    .filter((row)=>!requiredStage || (row.allowedStages??row.runtimeStages?.map((item)=>String(item).toUpperCase())??[]).includes(requiredStage))
    .filter((row)=>!requiredMode || !(row.supportedModes??[]).length || row.supportedModes.includes(requiredMode))
    .filter((row)=>!projectId || row.scope!=='PROJECT' || row.source===projectId)
    .filter((row)=>taskType==='skill_update' || row.name!=='novelos-skill-orchestration-guide')
    .map((row)=>{
    let semanticScore=0;
    const reasons=[];
    if (requiredStage) reasons.push(`stage:${requiredStage}`);
    if (requiredMode) reasons.push(`mode:${requiredMode}`);
    if (projectId && row.scope==='PROJECT') reasons.push(`project:${projectId}`);
    const taskTypeMatch=(row.taskTypes??[]).includes(taskType);
    if (taskTypeMatch) reasons.push(`taskType:${taskType}`);
    const triggerMatches=(row.triggerPhrases??[]).filter((phrase)=>phraseMatches(phrase,queryTokens));
    for (const phrase of triggerMatches) reasons.push(`trigger:${phrase}`);
    const negativeMatches=(row.negativeTriggers??[]).filter((phrase)=>phraseMatches(phrase,queryTokens));
    for (const phrase of negativeMatches) reasons.push(`negative:${phrase}`);
    const keywordMatches=(row.keywords??[]).filter((keyword)=>tokenize(normalized(keyword)).some((token)=>queryTokens.has(token)));
    if (keywordMatches.length) { semanticScore+=Math.min(12,keywordMatches.length*2); reasons.push(...keywordMatches.slice(0,4).map((item)=>`keyword:${item}`)); }
    const facetMatches=(row.writingFacets??[]).filter((facet)=>facets.has(normalized(facet)));
    if (facetMatches.length) { semanticScore+=Math.min(9,facetMatches.length*3); reasons.push(...facetMatches.map((item)=>`facet:${item}`)); }
    const genreMatches=(row.genres??[]).filter((genre)=>requestedGenres.has(normalized(genre)));
    if (genreMatches.length) { semanticScore+=Math.min(18,genreMatches.length*9); reasons.push(...genreMatches.map((item)=>`genre:${item}`)); }
    const projectOverride=row.scope==='PROJECT';
    const version=Number(row.version??0);
    const priority=Number(row.priority??0);
    // Score remains for audit display; execution order is the comparator below.
    const score=Number((semanticScore+priority/10+(taskTypeMatch?10:0)+triggerMatches.length*6-negativeMatches.length*9).toFixed(2));
    return {
      ...row,score,reasons,taskTypeMatch,triggerMatchCount:triggerMatches.length,
      projectOverride,version:Number.isFinite(version)?version:0,priority,
      semanticScore:Number(semanticScore.toFixed(2)),negativeMatchCount:negativeMatches.length,
    };
  })
    .filter((row)=>includeNegative || row.negativeMatchCount===0)
    .sort((a,b)=>
      Number(b.taskTypeMatch)-Number(a.taskTypeMatch)
      || b.triggerMatchCount-a.triggerMatchCount
      || Number(b.projectOverride)-Number(a.projectOverride)
      || b.version-a.version
      || b.priority-a.priority
      || b.semanticScore-a.semanticScore
      || a.entrypoint.localeCompare(b.entrypoint,'en')
    );
  return limit==null?ranked:ranked.slice(0,Math.max(0,Number(limit)));
}
