import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {
  RUNTIME, ensureDir, loadConfig, nowIso, readJson, rel, safeResolve, stripMarkdown, tokenize, writeJson
} from '@novelos/root/engine/lib/core.mjs';
import { aiStructured, resolveAiTaskConfig } from '@novelos/root/engine/lib/ai-provider-runtime.mjs';
import { buildStoryIndex, prepareStoryTask } from '@novelos/root/engine/lib/story-runtime.mjs';

const REPORT_ROOT=path.join(RUNTIME,'reports','semantic-audit');
const BUG_BASE='canon/05-dan-y/BUG_BASE.md';

const STOP=new Set(['chuong','chapter','va','cua','mot','nhung','cac','cho','voi','trong','tren','duoi','tu','den','khi','thi','ma','da','se','lai','khong','duoc','ve','nhu','vi','o','ra','vao']);

function norm(value) {
  return String(value??'').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
}
function tokens(value) {
  return tokenize(norm(value)).filter((x)=>!STOP.has(x)&&!/^\d+$/.test(x));
}
function jaccard(a,b) {
  const A=new Set(a),B=new Set(b);
  if(!A.size||!B.size) return 0;
  let hit=0; for(const x of A) if(B.has(x)) hit+=1;
  return hit/(A.size+B.size-hit);
}
function finding(severity,code,message,details={}) {
  return {severity,code,message,details};
}
function bugStats(text) {
  const source=String(text??'');
  const headings=[...source.matchAll(/^##\s+(BUG-\d+(?:-[A-Z]+)?)\b/gmu)];
  const status=(body)=>String(body).match(/\*{0,2}(?:Status|Trạng thái)\s*[:：]\*{0,2}\s*`?([A-Z_-]+)/i)?.[1]?.toUpperCase() ?? 'UNKNOWN';
  const counts={};
  const ids=[];
  for(let i=0;i<headings.length;i+=1) {
    const row=headings[i];
    const bodyStart=(row.index??0)+row[0].length;
    const bodyEnd=i+1<headings.length ? (headings[i+1].index??source.length) : source.length;
    const value=status(source.slice(bodyStart,bodyEnd));
    counts[value]=(counts[value]??0)+1;
    ids.push(row[1]);
  }
  return {count:headings.length,counts,ids};
}

const AI_SCHEMA={
  type:'object',
  additionalProperties:false,
  required:['summary','findings'],
  properties:{
    summary:{type:'string'},
    findings:{
      type:'array',
      maxItems:40,
      items:{
        type:'object',
        additionalProperties:false,
        required:['severity','code','chapterFrom','chapterTo','message','evidence','rule'],
        properties:{
          severity:{type:'string',enum:['critical','warning','info']},
          code:{type:'string'},
          chapterFrom:{type:'integer'},
          chapterTo:{type:'integer'},
          message:{type:'string'},
          evidence:{type:'string'},
          rule:{type:'string'}
        }
      }
    }
  }
};

async function aiSemanticPass({from,to}) {
  const prepared=await prepareStoryTask({
    task:'audit_conflict',
    from,
    to,
    query:`Semantic audit đa chương ${from}-${to}: tìm mâu thuẫn nhân quả, progression, quyền lực, cast-entry, hook heartbeat, secrecy budget, payoff, continuity và vi phạm BUG_BASE. Không sửa source.`
  });
  if(!prepared.ok) return {skipped:true,reason:(prepared.blocked??[]).join(' | '),findings:[]};
  const config=await loadConfig();
  const cfg=resolveAiTaskConfig(config,'critic',{});
  const context=await fsp.readFile(safeResolve(prepared.contextFile),'utf8');
  const result=await aiStructured({
    cfg,
    schema:AI_SCHEMA,
    language:'vi',
    temperature:0.12,
    messages:[
      {role:'system',content:'Bạn là Developmental Continuity Auditor. Ưu tiên tìm lỗi thật; không khen, không rewrite. Chỉ kết luận từ context. Phân biệt critical/warning/info. Evidence phải chỉ rõ chương hoặc source.'},
      {role:'user',content:`Audit range ${from}-${to}. Kiểm tra nhân-quả giữa nhiều chương, không chỉ lỗi từng card.\n\n${context.slice(0,60000)}`}
    ]
  });
  return {skipped:false,taskId:prepared.taskId,usage:result.usage??null,summary:result.value.summary,findings:result.value.findings??[]};
}

export async function semanticChapterAudit({from=1,to=null,ai=false,save=true}={}) {
  const rebuilt=await buildStoryIndex({force:false});
  const max=Number(rebuilt.storyMap.maxChapter??0);
  const start=Math.max(1,Number(from||1));
  const end=Math.min(max,Number(to||max));
  const cards=(rebuilt.storyMap.chapterCards??[]).filter((x)=>x.chapter>=start&&x.chapter<=end).sort((a,b)=>a.chapter-b.chapter);
  const findings=[];

  if(!cards.length) findings.push(finding('critical','NO_CHAPTER_CARDS',`Không có chapter card CURRENT trong range ${start}-${end}.`,{from:start,to:end}));

  for(let i=1;i<cards.length;i+=1) {
    if(cards[i].chapter!==cards[i-1].chapter+1) {
      findings.push(finding('critical','CHAPTER_GAP','Danh sách chương có khoảng trống trong range audit.',{previous:cards[i-1].chapter,next:cards[i].chapter}));
    }
  }

  const titles=new Map();
  for(const card of cards) {
    const key=norm(card.title).replace(/\s+/g,' ').trim();
    if(key) {
      const arr=titles.get(key)??[]; arr.push(card.chapter); titles.set(key,arr);
    }
    const unresolved=`${card.title} ${card.pov} ${card.plot} ${card.ending} ${card.constraints}`;
    if(/\b(?:TODO|TBD|FIXME|OPEN QUESTION|CHƯA KHÓA|CHƯA XÁC ĐỊNH)\b/i.test(unresolved)) {
      findings.push(finding('warning','UNRESOLVED_CARD_PLACEHOLDER',`Chương ${card.chapter} còn placeholder/chưa khóa trong card CURRENT.`,{chapter:card.chapter,file:card.file,line:card.line}));
    }
    const titleTokens=tokens(card.title);
    const bodyTokens=tokens(`${card.plot} ${card.pov}`);
    const overlap=titleTokens.filter((x)=>bodyTokens.includes(x));
    if(titleTokens.length>=2 && !overlap.length) {
      findings.push(finding('info','TITLE_LOW_SIGNPOST_OVERLAP',`Tiêu đề Chương ${card.chapter} ít liên hệ từ khóa với trục nội dung; cần review thủ công, không mặc định là lỗi.`,{chapter:card.chapter,title:card.title}));
    }
  }
  for(const [title,chapters] of titles) {
    if(chapters.length>1) findings.push(finding('warning','DUPLICATE_CHAPTER_TITLE',`Tiêu đề chương bị lặp: “${cards.find((x)=>norm(x.title).replace(/\s+/g,' ').trim()===title)?.title}”.`,{chapters}));
  }

  for(let i=0;i<cards.length;i+=1) {
    for(let j=i+1;j<cards.length;j+=1) {
      const similarity=jaccard(tokens(cards[i].plot),tokens(cards[j].plot));
      if(similarity>=0.82 && tokens(cards[i].plot).length>=8 && tokens(cards[j].plot).length>=8) {
        findings.push(finding('warning','NEAR_DUPLICATE_CHAPTER_BEAT',`Chương ${cards[i].chapter} và ${cards[j].chapter} có diễn biến quá giống nhau về từ khóa.`,{chapters:[cards[i].chapter,cards[j].chapter],similarity:Number(similarity.toFixed(3))}));
      }
    }
  }

  // Detect repeated card openings / mechanical task-chain phrasing.
  const firstPhrases=new Map();
  for(const card of cards) {
    const key=tokens(card.plot).slice(0,5).join(' ');
    if(!key) continue;
    const arr=firstPhrases.get(key)??[]; arr.push(card.chapter); firstPhrases.set(key,arr);
  }
  for(const [phrase,chapters] of firstPhrases) {
    if(chapters.length>=3) findings.push(finding('warning','MECHANICAL_BEAT_OPENING',`Ít nhất ${chapters.length} chapter card mở bằng cùng cấu trúc từ khóa.`,{phrase,chapters}));
  }

  let bugBase='';
  const bugFile=safeResolve(BUG_BASE);
  if(fs.existsSync(bugFile)) bugBase=await fsp.readFile(bugFile,'utf8');
  const bugs=bugStats(bugBase);

  let aiPass=null;
  if(ai && cards.length) {
    try {
      aiPass=await aiSemanticPass({from:start,to:end});
      for(const row of aiPass.findings??[]) findings.push({
        severity:row.severity,
        code:`AI_${row.code}`,
        message:row.message,
        details:{chapterFrom:row.chapterFrom,chapterTo:row.chapterTo,evidence:row.evidence,rule:row.rule,taskId:aiPass.taskId}
      });
    } catch(error) {
      aiPass={skipped:true,reason:error.message,findings:[]};
      findings.push(finding('info','AI_SEMANTIC_AUDIT_SKIPPED','Không chạy được semantic AI pass; deterministic pass vẫn hoàn tất.',{reason:error.message}));
    }
  }

  const report={
    schemaVersion:'1.0',
    generatedAt:new Date().toISOString(),
    knowledgeVersion:rebuilt.knowledge.version,
    range:{from:start,to:end},
    chapterCount:cards.length,
    bugBase:bugs,
    deterministic:true,
    aiRequested:Boolean(ai),
    aiPass,
    findings,
    counts:{
      critical:findings.filter((x)=>x.severity==='critical').length,
      warnings:findings.filter((x)=>x.severity==='warning').length,
      info:findings.filter((x)=>x.severity==='info').length,
    }
  };
  if(save) {
    await ensureDir(REPORT_ROOT);
    const file=path.join(REPORT_ROOT,`semantic-${String(start).padStart(4,'0')}-${String(end).padStart(4,'0')}-${Date.now()}.json`);
    await writeJson(file,report);
    report.reportFile=rel(file);
  }
  return report;
}
