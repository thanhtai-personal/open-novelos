import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { RUNTIME, getIndex, loadConfig, nowIso, readJson, rel, safeResolve, sha256, walkFiles, writeJson } from '@novelos/root/engine/lib/core.mjs';
import { aiStructured, resolveAiTaskConfig } from '@novelos/root/engine/lib/ai-provider-runtime.mjs';
import { stripNovelOsSyncId } from '@novelos/root/shared/story-markdown/markdown-utils.mjs';
import { stripNovelOsSyncEnvelope } from '@novelos/root/shared/story-markdown/sync-envelope.mjs';
import {
  mergeCharacterState,
  rebuildChapterTimeline,
} from '@novelos/root/engine/lib/chapter-state-timeline.mjs';

const CHARACTER_SCHEMA={
  type:'object',required:['summary','cultivation','location','condition','relationships','knownSecrets','lastAppearance'],
  properties:{
    summary:{type:'string'},cultivation:{type:'string'},location:{type:'string'},condition:{type:'string'},
    relationships:{type:'array',items:{type:'string'},maxItems:20},knownSecrets:{type:'array',items:{type:'string'},maxItems:20},lastAppearance:{type:'integer'}
  }
};
const TIMELINE_SCHEMA={type:'object',required:['events'],properties:{events:{type:'array',maxItems:80,items:{type:'object',required:['chapter','label'],properties:{chapter:{type:'integer'},label:{type:'string'},participants:{type:'array',items:{type:'string'}},location:{type:'string'}}}}}};
const CHAPTER_PROJECTION_SCHEMA={
  type:'object',required:['summary','characters'],properties:{
    summary:{type:'string'},
    characters:{type:'array',items:{type:'object',required:['name','relevance','evidence'],properties:{
      name:{type:'string'},relevance:{type:'string',enum:['appears','state_changed_off_page','plot_relevant_reference']},
      evidence:{type:'array',items:{type:'string'}},
      cultivation:{type:'string'},location:{type:'string'},condition:{type:'string'},currentActivity:{type:'string'},goal:{type:'string'},stateSummary:{type:'string'}
    }}}
  }
};

function chapterOf(file){return Number(path.basename(file).match(/(?:Chuong-|chapter[-_]?)(\d+)/i)?.[1]??0);}
async function chapterSources(config){
  const roots=[
    {path:config.writingRuntime?.readyChapterRoot??'manuscript/ready',status:'ready',priority:3},
    {path:config.writingRuntime?.draftChapterRoot??'manuscript/drafts',status:'draft',priority:2},
    {path:config.writingRuntime?.rawChapterRoot??'manuscript/raw',status:'raw',priority:1},
  ];
  const found=[];
  for(const root of roots){
    const dir=safeResolve(root.path); if(!fs.existsSync(dir)) continue;
    for(const file of await walkFiles(dir,{extensions:new Set(['.md'])})){
      const chapter=chapterOf(file); if(!chapter) continue;
      found.push({chapter,file,path:rel(file),status:root.status,priority:root.priority});
    }
  }
  const rows=[];
  for(const chapter of [...new Set(found.map((row)=>row.chapter))].sort((a,b)=>a-b)){
    const candidates=found.filter((row)=>row.chapter===chapter).sort((a,b)=>b.priority-a.priority||a.path.localeCompare(b.path,'vi'));
    const priority=candidates[0]?.priority??0;
    const selected=candidates.filter((row)=>row.priority===priority);
    const chunks=[];
    for(const row of selected){
      const raw=await fsp.readFile(row.file,'utf8');
      chunks.push({row,text:stripNovelOsSyncId(stripNovelOsSyncEnvelope(raw))});
    }
    const text=chunks.map(({row,text})=>`<!-- source: ${row.path} -->\n${text}`).join('\n\n');
    rows.push({chapter,status:selected[0]?.status??'draft',paths:selected.map(({path})=>path),text,hash:sha256(chunks.map(({text})=>text).join('\n\n'))});
  }
  return rows;
}

function chapterTitle(text,chapter,fallback){
  const title=String(text??'').split(/\r?\n/).slice(0,18).map((line)=>line.match(/^#{1,3}\s+(.+?)\s*#*$/)?.[1]?.trim()).find((value)=>value&&new RegExp(`(?:chương|chapter)\\s*0*${chapter}\\b`,'i').test(value));
  return title?.replace(/^chương\s+\d+\s*[—–:-]?\s*/iu,'').replace(/^chapter\s+\d+\s*[—–:-]?\s*/iu,'').trim()||fallback||`Chương ${chapter}`;
}

async function chapterCardData(){
  const map=new Map();
  const merge=(rows)=>{for(const row of rows??[]){const chapter=Number(row.chapter??row.data?.chapter);if(!Number.isInteger(chapter)||chapter<=0)continue;const old=map.get(chapter)??{};map.set(chapter,{...old,...row,outlineNodeIds:[...(old.outlineNodeIds??[]),...(row.outlineNodeIds??row.data?.plannedOutlineNodeIds??[])]});}};
  const storyMapFile=path.join(RUNTIME,'state','development','story-map.json');
  if(fs.existsSync(storyMapFile)) merge((await readJson(storyMapFile)).chapterCards);
  const draftFile=path.join(RUNTIME,'plans','chapter-list','draft.json');
  if(fs.existsSync(draftFile)) merge((await readJson(draftFile)).rows);
  const graphFile=path.join(RUNTIME,'state','graph','story-graph.json');
  if(fs.existsSync(graphFile)){
    const graph=await readJson(graphFile); merge((graph.nodes??[]).filter((node)=>node.kind==='chapter').map((node)=>({chapter:node.data?.chapter,title:node.data?.title,outlineNodeIds:node.data?.plannedOutlineNodeIds})));
    for(const edge of graph.edges??[]){
      if(!['chapter_candidate_outline','chapter_uses_outline'].includes(String(edge.kind??''))) continue;
      const node=(graph.nodes??[]).find((candidate)=>candidate.id===edge.from&&candidate.kind==='chapter');
      if(node) merge([{chapter:node.data?.chapter,outlineNodeIds:[edge.to]}]);
    }
  }
  return map;
}

async function validNarrativeSnapshot(chapter,historyIndex){
  const indexed=historyIndex?.chapters?.[String(chapter)];
  if(indexed?.valid===false) return null;
  const file=path.join(RUNTIME,'state','narrative','history',`chapter-${String(chapter).padStart(4,'0')}`,'after.json');
  if(!fs.existsSync(file)) return null;
  try{return await readJson(file);}catch{return null;}
}

function characterSources(index){
  return [...new Set((index.entries??[]).filter((row)=>row.category==='character').map((row)=>String(row.title??'').trim()).filter(Boolean))].slice(0,160);
}

function characterResolver(index){
  const normalize=(value)=>String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/đ/giu,'d').trim().toLocaleLowerCase('vi');
  const byName=new Map();
  for(const entry of index.entries??[]){
    if(entry.category!=='character'||!entry.path) continue;
    const id=sha256(entry.path).slice(0,12);
    for(const name of [entry.title,...(entry.aliases??[])]){
      const key=normalize(name); if(!key) continue;
      const matches=byName.get(key)??new Map();matches.set(id,{sourcePath:entry.path,canonicalName:entry.title});byName.set(key,matches);
    }
  }
  return (name)=>{const matches=byName.get(normalize(name));return matches?.size===1?{id:[...matches.keys()][0],...[...matches.values()][0]}:null;};
}

async function projectChapterCharacters({chapter,source,previous,index,config,args}){
  const cfg=resolveAiTaskConfig(config,'characterState',{
    ...(args.provider?{provider:String(args.provider)}:{}),
    ...(args.apiKey?{apiKey:String(args.apiKey)}:{}),
  });
  const known=[...new Set([...Object.keys(previous),...characterSources(index)])].slice(0,180);
  const result=await aiStructured({cfg,schema:CHAPTER_PROJECTION_SCHEMA,language:'vi',temperature:0.1,messages:[
    {role:'system',content:'Bạn trích xuất hình chiếu trạng thái nhân vật SAU ĐÚNG MỘT chương NovelOS. Chỉ trả về nhân vật xuất hiện, thay đổi trạng thái ngoài trang, hoặc được nhắc tới có ý nghĩa cho continuity. Mỗi nhân vật phải có relevance và evidence là trích đoạn nguyên văn từ chương; nhắc tên thoáng qua không đủ. Trường chưa được xác lập thì bỏ trống. Giữ chi tiết trước đó nếu chương không thay đổi; không suy đoán và không biến đề xuất thành canon. currentActivity là việc nhân vật đang làm ở cuối chương, chỉ ghi khi chính văn chứng minh. Đây là dữ liệu dẫn xuất có thể được tác giả rà soát.'},
    {role:'user',content:`Chương ${chapter.chapter}. Nguồn hiện chọn: ${chapter.status}.\n\nTRẠNG THÁI DẪN XUẤT TRƯỚC CHƯƠNG (chỉ làm ngữ cảnh nối tiếp):\n${JSON.stringify(previous).slice(0,18000)}\n\nTÊN NHÂN VẬT ĐÃ BIẾT (có thể thêm nhân vật mới nếu văn bản gọi tên rõ):\n${known.join(' · ')||'Chưa có danh sách.'}\n\nCHÍNH VĂN CHƯƠNG ${chapter.chapter}:\n${source.text.slice(0,32000)}`}
  ]});
  const relevantCharacters=(result.value.characters??[]).map((row)=>{
    const evidence=(row.evidence??[]).filter((quote)=>typeof quote==='string'&&quote.trim()&&source.text.includes(quote.trim()))
      .map((quote)=>({sourceRef:source.paths[0]??`chapter-${chapter.chapter}`,sourceHash:source.hash,excerptOrRange:quote.trim()}));
    return {...row,evidence};
  });
  const updates=relevantCharacters.map(({name,relevance,evidence,...state})=>({name,...state}));
  return {summary:String(result.value.summary??''),characters:mergeCharacterState(previous,updates),relevantCharacters,usage:result.usage??null};
}

export async function syncChapterStateTimeline(args={}){
  const config=await loadConfig();
  const sources=await chapterSources(config);
  const [cards,index,existing,historyIndex,knowledge,correctionsDocument]=await Promise.all([
    chapterCardData(),getIndex(),
    (async()=>{const file=path.join(RUNTIME,'state','timeline','chapter-state-timeline.json');return fs.existsSync(file)?readJson(file):{chapters:[]};})(),
    (async()=>{const file=path.join(RUNTIME,'state','narrative','history','index.json');return fs.existsSync(file)?readJson(file):{};})(),
    readJson(path.join(RUNTIME,'state','knowledge','manifest.json'),{}),
    readJson(path.join(RUNTIME,'state','timeline','chapter-projection-corrections.json'),{schemaVersion:'1.0',revisions:[]}),
  ]);
  const projection=await rebuildChapterTimeline({
    sources,
    cards,
    existingPoints:existing.chapters??[],
    historyForChapter:(chapter)=>validNarrativeSnapshot(chapter,historyIndex),
    projectChapter:({chapter,previous})=>projectChapterCharacters({chapter,source:chapter,previous,index,config,args}),
    projectSnapshot:({chapter,previous})=>projectChapterCharacters({chapter,source:chapter,previous,index,config,args}),
    correctionsDocument,
    resolveCharacter:characterResolver(index),
    titleForSource:({source,chapter,card})=>chapterTitle(source.text,chapter,card.title),
    force:Boolean(args.force),
    updatedAt:nowIso,
  });
  const file=path.join(RUNTIME,'state','timeline','chapter-state-timeline.json');
  await writeJson(file,{schemaVersion:'2.0',generatedAt:nowIso(),sourceKnowledgeVersion:knowledge.version??null,latestChapter:projection.latestChapter,currentChapter:projection.latestChapter,chapters:projection.points});
  return {ok:true,latestChapter:projection.latestChapter,chapters:projection.points.length,updated:projection.updated,file:rel(file)};
}

async function latestProse({count=3}={}){
  const roots=['manuscript/ready','manuscript/drafts','manuscript/raw'];
  const rows=[];
  for(const root of roots){
    const dir=safeResolve(root); if(!fs.existsSync(dir)) continue;
    for(const file of await walkFiles(dir,{extensions:new Set(['.md'])})) { const chapter=chapterOf(file); if(chapter) rows.push({file,chapter,priority:root.includes('/ready')?3:root.includes('/drafts')?2:1}); }
  }
  const max=Math.max(0,...rows.map((r)=>r.chapter));
  const wanted=[...new Set(rows.map((r)=>r.chapter).filter((n)=>n<=max).sort((a,b)=>b-a))].slice(0,count);
  const chosen=[];
  for(const chapter of wanted){
    const same=rows.filter((r)=>r.chapter===chapter).sort((a,b)=>b.priority-a.priority || rel(a.file).localeCompare(rel(b.file),'vi'));
    const bestPriority=same[0]?.priority??0;
    for(const row of same.filter((r)=>r.priority===bestPriority).sort((a,b)=>rel(a.file).localeCompare(rel(b.file),'vi'))) {
      const text=await fsp.readFile(row.file,'utf8'); chosen.push({chapter,path:rel(row.file),text:text.slice(0,24000)});
    }
  }
  return {maxChapter:max,rows:chosen};
}

export async function syncOneCharacterWithAi(args={}){
  const name=String(args.name??args.character??'').trim(); if(!name) throw new Error('Thiếu --name nhân vật cần sync.');
  const config=await loadConfig(); const cfg=resolveAiTaskConfig(config,'characterState',{});
  const file=path.join(RUNTIME,'state','characters','characters.json');
  const state=fs.existsSync(file)?await readJson(file):{schemaVersion:'1.0',characters:[]};
  const normalized=name.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
  let character=(state.characters??[]).find((row)=>String(row.name??'').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d')===normalized);
  if(!character) {
    const index=await getIndex();
    const entry=(index.entries??[]).find((row)=>row.category==='character' && String(row.title??'').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d')===normalized);
    if(!entry) throw new Error(`Không tìm thấy nhân vật “${name}” trong source index.`);
    character={id:sha256(entry.path).slice(0,12),name:entry.title,aliases:entry.aliases??[],location:null,cultivation:null,injuries:[],items:[],relationships:[],knownSecrets:[],unknownSecrets:[],lastAppearance:null,derivedFrom:[entry.path],lastIndexedHash:entry.hash,stale:true};
    state.characters=[...(state.characters??[]),character];
  }
  const sources=[];
  for(const source of character.derivedFrom??[]){ const abs=safeResolve(source); if(fs.existsSync(abs)) sources.push(`### ${source}\n${(await fsp.readFile(abs,'utf8')).slice(0,18000)}`); }
  const prose=await latestProse({count:3});
  const result=await aiStructured({cfg,schema:CHARACTER_SCHEMA,language:'vi',temperature:0.15,messages:[
    {role:'system',content:'Bạn cập nhật trạng thái hiện tại của đúng MỘT nhân vật NovelOS. Chỉ suy từ canon và chính văn đã viết; không phát minh sự kiện mới. Nếu chưa xác định, dùng chuỗi “Chưa xác định”. Trả tiếng Việt.'},
    {role:'user',content:`Nhân vật: ${character.name}\nChương mới nhất đã viết: ${prose.maxChapter}\n\nSOURCE NHÂN VẬT:\n${sources.join('\n\n')}\n\nCHÍNH VĂN GẦN NHẤT:\n${prose.rows.map((r)=>`### Chương ${r.chapter} · ${r.path}\n${r.text}`).join('\n\n')}`}
  ]});
  const updated={...character,...result.value,location:result.value.location,cultivation:result.value.cultivation,relationships:result.value.relationships,knownSecrets:result.value.knownSecrets,lastAppearance:Number(result.value.lastAppearance ?? character.lastAppearance ?? 0)||null,currentSummary:result.value.summary,currentCondition:result.value.condition,syncedThroughChapter:prose.maxChapter,syncedAt:nowIso(),stale:false};
  state.characters=(state.characters??[]).map((row)=>row===character?updated:row); state.generatedAt=nowIso();
  await writeJson(file,state); return {ok:true,name:character.name,syncedThroughChapter:prose.maxChapter,character:updated,usage:result.usage??null};
}

export async function syncTimelineWithAi(args={}){
  const chapterStateTimeline=await syncChapterStateTimeline(args);
  const config=await loadConfig(); const cfg=resolveAiTaskConfig(config,'timelineSync',{
    ...(args.provider?{provider:String(args.provider)}:{}),
    ...(args.apiKey?{apiKey:String(args.apiKey)}:{}),
  }); const prose=await latestProse({count:5});
  if(!prose.rows.length) return {ok:true,events:0,syncedThroughChapter:0,chapterStateTimeline};
  const result=await aiStructured({cfg,schema:TIMELINE_SCHEMA,language:'vi',temperature:0.15,messages:[
    {role:'system',content:'Bạn cập nhật dòng thời gian NovelOS từ chính văn đã viết. Chỉ ghi sự kiện thực sự xảy ra, tiếng Việt, ngắn gọn; không thêm canon.'},
    {role:'user',content:`Chương mới nhất đã viết: ${prose.maxChapter}. Trích các mốc sự kiện quan trọng từ các chương gần nhất sau:\n\n${prose.rows.map((r)=>`### Chương ${r.chapter} · ${r.path}\n${r.text}`).join('\n\n')}`}
  ]});
  const file=path.join(RUNTIME,'state','timeline','timeline.json'); const existing=fs.existsSync(file)?await readJson(file):{schemaVersion:'1.0',events:[]};
  const retained=(existing.events??[]).filter((row)=>Number(row.chapter??row.sourceChapter??0)<Math.max(1,prose.maxChapter-4));
  const fresh=(result.value.events??[]).map((row,index)=>({id:`EVT-AI-${row.chapter}-${index+1}`,label:String(row.label??''),chapter:Number(row.chapter??0),order:Number(row.chapter??0)*100+index,location:String(row.location??''),participants:row.participants??[],source:{path:'manuscript',line:null},confidence:'derived-ai',syncedAt:nowIso()})).filter((row)=>row.chapter>0&&row.label);
  await writeJson(file,{schemaVersion:'1.1',generatedAt:nowIso(),syncedThroughChapter:prose.maxChapter,events:[...retained,...fresh].sort((a,b)=>Number(a.chapter??0)-Number(b.chapter??0)||Number(a.order??0)-Number(b.order??0))});
  return {ok:true,events:fresh.length,syncedThroughChapter:prose.maxChapter,chapterStateTimeline,usage:result.usage??null};
}
