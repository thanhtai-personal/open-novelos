import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveRegisteredProjectRoot } from '../project-root.mjs';

const PROJECT_MARKERS=[
  'Demo Story',
  'Tam Sơn',
  'Ngọc Giao',
  'Liên Chiếu',
  'Thiên Nam',
  'Huyền Nguyên',
  'Đại Tế',
];

const LEGACY_PROJECT_SKILLS=new Set([
  'skills/SKILL.md',
  'skills/novel-project-strategy/SKILL.md',
  'skills/novel-writing/SKILL.md',
  'skills/outline-engineering/SKILL.md',
]);
const ALLOWED_INDEX_CATEGORIES=new Set([
  'writing-rule','writing-craft','writing-genre','writing-example','writing-contrast',
  'writing-anti-pattern','writing-rubric','style','governance','supporting',
  'ARC_OUTLINE','CHAPTER_OUTLINE','CHAPTER_WRITING','CONTINUITY','CRITIQUE','IDEATION',
  'POV','REVISION','SCENE_WRITING','STYLE','XIANXIA_AUTHENTICITY',
]);

async function exists(file) {
  try { await fsp.access(file); return true; }
  catch { return false; }
}

async function walk(root,{name=null,extensions=null}={}) {
  if (!await exists(root)) return [];
  const out=[];
  const visit=async(directory)=>{
    for (const entry of await fsp.readdir(directory,{withFileTypes:true})) {
      const target=path.join(directory,entry.name);
      if (entry.isDirectory()) await visit(target);
      else if ((!name || entry.name===name) && (!extensions || extensions.has(path.extname(entry.name).toLowerCase()))) out.push(target);
    }
  };
  await visit(root);
  return out.sort((a,b)=>a.localeCompare(b,'en'));
}

function frontmatter(content) {
  const match=String(content??'').match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return null;
  const header=match[1];
  const value=(key)=>header.match(new RegExp(`^${key}:\\s*["']?(.+?)["']?\\s*$`,'m'))?.[1]?.trim() ?? '';
  return {name:value('name'),description:value('description')};
}

function referenceTargets(content) {
  const found=new Set();
  for (const pattern of [/`(references\/[^`]+\.md)`/g,/\]\((references\/[^)]+\.md)\)/g]) {
    for (const match of String(content??'').matchAll(pattern)) found.add(match[1].split('#')[0]);
  }
  return [...found];
}

function relativeLabel(file,{appRoot,projectRoot}) {
  const normalized=(value)=>value.split(path.sep).join('/');
  if (file.startsWith(projectRoot+path.sep) || file===projectRoot) return normalized(path.relative(projectRoot,file));
  return `@novelos/${normalized(path.relative(appRoot,file))}`;
}

function validateIndex({index,meta,label,scope,issues}) {
  const prefix=scope==='user'?'USER_SKILL':'PROJECT_SKILL';
  if (meta?.name && index?.name!==meta.name) {
    issues.push({code:`${prefix}_INDEX_NAME_MISMATCH`,path:label,message:`skill.index.json name '${index?.name??''}' không khớp '${meta.name}'.`});
  }
  const indexing=index?.indexing;
  if (!indexing || !Array.isArray(indexing.keywords) || !Array.isArray(indexing.taskTypes)) {
    issues.push({code:`INVALID_${prefix}_INDEX`,path:label,message:'skill.index.json thiếu indexing.keywords/taskTypes.'});
  }
  if (indexing?.category && !ALLOWED_INDEX_CATEGORIES.has(String(indexing.category))) {
    issues.push({code:`INVALID_${prefix}_CATEGORY`,path:label,message:`Category không được hỗ trợ: ${indexing.category}.`});
  }
  const limits={keywords:[50,80],triggerPhrases:[30,160],negativeTriggers:[30,160],taskTypes:[20,80],writingFacets:[30,80]};
  for (const [field,[countLimit,lengthLimit]] of Object.entries(limits)) {
    const rows=indexing?.[field]??[];
    if (!Array.isArray(rows) || rows.length>countLimit || rows.some((item)=>typeof item!=='string' || !item.trim() || item.length>lengthLimit)) {
      issues.push({code:`INVALID_${prefix}_METADATA`,path:label,message:`indexing.${field} vượt giới hạn hoặc chứa giá trị không hợp lệ.`});
    }
  }
  if (scope==='project' && ['scope','projectId','project_id','sourceRef','source_ref'].some((field)=>index[field]!==undefined || indexing?.[field]!==undefined)) {
    issues.push({code:'PROJECT_SKILL_SCOPE_LEAK',path:label,message:'Project skill sidecar không được tự khai báo scope/project/source path.'});
  }
}

export async function auditSkillSystem({appRoot,projectRoot}={}) {
  if (!appRoot || !projectRoot) throw new Error('auditSkillSystem cần appRoot và projectRoot.');
  const roots=[
    {scope:'system',root:path.join(appRoot,'skills')},
    {scope:'user',root:path.join(appRoot,'user-skills')},
    {scope:'project-agent',root:path.join(projectRoot,'.agents','skills')},
    {scope:'project',root:path.join(projectRoot,'skills')},
  ];
  const entrypoints=[];
  for (const root of roots) {
    for (const file of await walk(root.root,{name:'SKILL.md'})) entrypoints.push({...root,file});
  }
  const legacyProjectSkill=path.join(projectRoot,'skills','SKILL.md');
  if (await exists(legacyProjectSkill) && !entrypoints.some((entry)=>entry.file===legacyProjectSkill)) {
    entrypoints.push({scope:'project',root:path.join(projectRoot,'skills'),file:legacyProjectSkill});
  }

  const issues=[];
  const skills=[];
  // System skills and a project adapter may intentionally share the same
  // public name (the adapter adds project-specific routing to a global skill).
  // Names still must be unique within each scope so retrieval cannot become
  // ambiguous among skills with the same authority.
  const namesByScope=new Map();
  for (const entry of entrypoints.sort((a,b)=>a.file.localeCompare(b.file,'en'))) {
    const content=await fsp.readFile(entry.file,'utf8');
    const meta=frontmatter(content);
    const label=relativeLabel(entry.file,{appRoot,projectRoot});
    const lines=content.split(/\r?\n/).length-(content.endsWith('\n')?1:0);
    skills.push({path:label,scope:entry.scope,name:meta?.name??null,lines,bytes:Buffer.byteLength(content)});
    if (!meta) {
      issues.push({code:'MISSING_FRONTMATTER',path:label,message:'SKILL.md phải có YAML frontmatter.'});
    } else {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(meta.name)) issues.push({code:'INVALID_SKILL_NAME',path:label,message:`Tên skill không hợp lệ: ${meta.name||'(trống)'}`});
      if (!meta.description) issues.push({code:'MISSING_DESCRIPTION',path:label,message:'Frontmatter thiếu description.'});
      if (meta.description.length>1024) issues.push({code:'DESCRIPTION_TOO_LONG',path:label,message:'Description vượt 1024 ký tự.'});
      if (meta.name) {
        const scopeName=`${entry.scope}:${meta.name}`;
        if (namesByScope.has(scopeName)) issues.push({code:'DUPLICATE_SKILL_NAME',path:label,message:`Trùng name trong scope ${entry.scope} với ${namesByScope.get(scopeName)}.`});
        else namesByScope.set(scopeName,label);
      }
    }
    const lineLimit=entry.file===legacyProjectSkill ? 180 : 500;
    if (lines>lineLimit) issues.push({code:'OVERSIZED_SKILL_ENTRYPOINT',path:label,message:`SKILL.md có ${lines} dòng; giới hạn ${lineLimit}. Chuyển chi tiết sang references/.`});
    for (const reference of referenceTargets(content)) {
      if (!await exists(path.join(path.dirname(entry.file),reference))) issues.push({code:'BROKEN_REFERENCE',path:label,message:`Không tìm thấy ${reference}.`});
    }
    if (entry.scope==='user') {
      const indexFile=path.join(path.dirname(entry.file),'skill.index.json');
      if (!await exists(indexFile)) issues.push({code:'MISSING_USER_SKILL_INDEX',path:label,message:'User skill thiếu skill.index.json.'});
      else {
        try {
          const index=JSON.parse(await fsp.readFile(indexFile,'utf8'));
          validateIndex({index,meta,label,scope:'user',issues});
        } catch (error) {
          issues.push({code:'INVALID_USER_SKILL_INDEX',path:label,message:`skill.index.json không hợp lệ: ${error.message}`});
        }
      }
    }
    if (entry.scope==='project' && label!=='skills/SKILL.md') {
      const indexFile=path.join(path.dirname(entry.file),'skill.index.json');
      if (!await exists(indexFile)) {
        if (!LEGACY_PROJECT_SKILLS.has(label)) issues.push({code:'MISSING_PROJECT_SKILL_INDEX',path:label,message:'Project skill mới thiếu skill.index.json; chỉ legacy adapter được dùng fallback metadata.'});
      } else {
        try {
          const index=JSON.parse(await fsp.readFile(indexFile,'utf8'));
          validateIndex({index,meta,label,scope:'project',issues});
        } catch (error) {
          issues.push({code:'INVALID_PROJECT_SKILL_INDEX',path:label,message:`skill.index.json không hợp lệ: ${error.message}`});
        }
      }
    }
  }

  for (const indexFile of await walk(path.join(projectRoot,'skills'),{name:'skill.index.json'})) {
    const entrypoint=path.join(path.dirname(indexFile),'SKILL.md');
    if (!await exists(entrypoint)) {
      issues.push({code:'ORPHAN_PROJECT_SKILL_INDEX',path:relativeLabel(indexFile,{appRoot,projectRoot}),message:'skill.index.json không có SKILL.md cùng bundle.'});
    }
  }

  for (const file of await walk(path.join(appRoot,'skills'),{extensions:new Set(['.md'])})) {
    const content=await fsp.readFile(file,'utf8');
    const label=relativeLabel(file,{appRoot,projectRoot});
    for (const marker of PROJECT_MARKERS) {
      if (content.includes(marker)) issues.push({code:'PROJECT_LEAK_IN_GLOBAL_SKILL',path:label,message:`Global skill chứa dữ kiện/áp dụng riêng của project: ${marker}.`});
    }
    if (/canon\/[0-9]/.test(content)) issues.push({code:'PROJECT_PATH_IN_GLOBAL_SKILL',path:label,message:'Global skill chứa đường dẫn canon cục bộ; route này phải nằm ở project adapter.'});
  }

  issues.sort((a,b)=>a.path.localeCompare(b.path,'en')||a.code.localeCompare(b.code,'en'));
  return {ok:issues.length===0,skills,issues};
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
  const result=await auditSkillSystem({appRoot,projectRoot});
  process.stdout.write(`${JSON.stringify(result,null,2)}\n`);
  if (!result.ok) process.exitCode=1;
}

if (process.argv[1] && import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) await runCli();
