import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {
  RUNTIME, ensureDir, loadConfig, nowIso, rel, safeResolve, sha256, stripMarkdown, walkFiles, writeJson
} from '@novelos/root/engine/lib/core.mjs';

const STYLE_STATE = path.join(RUNTIME,'state','writing','style-fingerprint.json');
const STYLE_REPORT_ROOT = path.join(RUNTIME,'reports','style');

const STOP = new Set([
  'va','la','cua','co','mot','nhung','cac','cho','voi','trong','tren','duoi','tu','den','khi','thi','ma','da','dang','se','lai',
  'khong','duoc','bi','boi','ve','nhu','neu','vi','o','ra','vao','len','xuong','nay','do','ay','kia','ho','han','minh','nguoi',
  'noi','gi','nua','cung','chi','rat','hon','van','sau','truoc','qua','the','roi','day','de','theo'
]);

function norm(value) {
  return String(value ?? '').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
}
function words(value) {
  return norm(stripMarkdown(String(value ?? '')))
    .split(/[^a-z0-9\p{L}]+/u)
    .filter(Boolean);
}
function percentile(values,p) {
  if (!values.length) return 0;
  const sorted=[...values].sort((a,b)=>a-b);
  const at=Math.min(sorted.length-1,Math.max(0,Math.round((sorted.length-1)*p)));
  return sorted[at];
}
function mean(values) {
  return values.length ? values.reduce((a,b)=>a+b,0)/values.length : 0;
}
function stddev(values) {
  if (values.length<2) return 0;
  const m=mean(values);
  return Math.sqrt(values.reduce((s,x)=>s+(x-m)**2,0)/(values.length-1));
}
function round(n,d=3) {
  return Number(Number(n||0).toFixed(d));
}
function chapterFromName(name) {
  return Number(name.match(/(?:Chuong|chapter)[-_]?0*(\d{1,6})/i)?.[1] ?? name.match(/^0*(\d{1,6})[_-]/)?.[1] ?? 0);
}
function sentenceRows(text) {
  const clean=String(text??'')
    .replace(/^#{1,6}\s+.+$/gm,' ')
    .replace(/```[\s\S]*?```/g,' ')
    .replace(/\s+/g,' ')
    .trim();
  if (!clean) return [];
  return clean.split(/(?<=[.!?…])\s+(?=[“"—A-ZÀ-Ỹ0-9])/u).map((x)=>x.trim()).filter((x)=>words(x).length>=2);
}
function paragraphs(text) {
  return String(text??'').replace(/^#{1,6}\s+.+$/gm,'').split(/\n\s*\n+/).map((x)=>x.trim()).filter(Boolean);
}
function dialogueParagraph(p) {
  return /^(?:[“"]|—\s*|-\s+|[A-ZÀ-Ỹ][^:\n]{0,40}:\s*[“"])/u.test(p.trim());
}
function opening(sentence,count=3) {
  return words(sentence).slice(0,count).join(' ');
}
function ngrams(tokens,n) {
  const out=[];
  for(let i=0;i+n<=tokens.length;i+=1) {
    const gram=tokens.slice(i,i+n);
    if (gram.filter((x)=>!STOP.has(x)).length<Math.max(2,Math.floor(n/2))) continue;
    out.push(gram.join(' '));
  }
  return out;
}
function topCounts(values,min=2,limit=20) {
  const map=new Map();
  for(const value of values) {
    if (!value) continue;
    map.set(value,(map.get(value)??0)+1);
  }
  return [...map.entries()].filter(([,count])=>count>=min).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'vi')).slice(0,limit).map(([value,count])=>({value,count}));
}

export function analyzeProseStyle(text,{path:sourcePath=null,chapter=0}={}) {
  const tokenList=words(text);
  const sentences=sentenceRows(text);
  const paras=paragraphs(text);
  const sentenceWordCounts=sentences.map((x)=>words(x).length);
  const paragraphWordCounts=paras.map((x)=>words(x).length);
  const dialogueCount=paras.filter(dialogueParagraph).length;
  const openings=sentences.map((x)=>opening(x,3)).filter(Boolean);
  const six=ngrams(tokenList,6);
  const eight=ngrams(tokenList,8);
  const unique=new Set(tokenList);
  return {
    schemaVersion:'1.0',
    path:sourcePath,
    chapter:Number(chapter||0),
    hash:sha256(String(text??'')),
    metrics:{
      words:tokenList.length,
      sentences:sentences.length,
      paragraphs:paras.length,
      lexicalDiversity:round(tokenList.length?unique.size/tokenList.length:0,4),
      meanSentenceWords:round(mean(sentenceWordCounts)),
      medianSentenceWords:round(percentile(sentenceWordCounts,0.5)),
      p90SentenceWords:round(percentile(sentenceWordCounts,0.9)),
      meanParagraphWords:round(mean(paragraphWordCounts)),
      p90ParagraphWords:round(percentile(paragraphWordCounts,0.9)),
      dialogueParagraphRatio:round(paras.length?dialogueCount/paras.length:0,4),
      questionRate:round(sentences.length?sentences.filter((x)=>/[?？]\s*$/.test(x)).length/sentences.length:0,4),
      exclamationRate:round(sentences.length?sentences.filter((x)=>/[!！]\s*$/.test(x)).length/sentences.length:0,4),
      ellipsisPer1kWords:round(tokenList.length?((String(text).match(/…|\.\.\./g)??[]).length/tokenList.length)*1000:0),
    },
    repeatedOpenings:topCounts(openings,3,12),
    repeatedSixGrams:topCounts(six,3,12),
    repeatedEightGrams:topCounts(eight,2,12),
    normalizedSentences:sentences.map((x)=>norm(x).replace(/\s+/g,' ').trim()).filter((x)=>x.length>=24),
  };
}

async function proseRoots() {
  const config=await loadConfig();
  return {
    ready:String(config.writingRuntime?.readyChapterRoot ?? 'manuscript/ready'),
    drafts:String(config.writingRuntime?.draftChapterRoot ?? 'manuscript/drafts'),
    raw:String(config.writingRuntime?.rawChapterRoot ?? 'manuscript/raw'),
  };
}
export async function collectProseForStyle({source='ready',from=1,to=null}={}) {
  const roots=await proseRoots();
  const rootName=roots[source] ?? String(source);
  const root=safeResolve(rootName);
  if (!fs.existsSync(root)) return [];
  const rows=[];
  for(const file of await walkFiles(root,{extensions:new Set(['.md','.txt'])})) {
    if (path.basename(file).toLowerCase()==='readme.md') continue;
    const chapter=chapterFromName(path.basename(file));
    if (!chapter || chapter<Number(from||1) || (to && chapter>Number(to))) continue;
    const text=await fsp.readFile(file,'utf8');
    rows.push({chapter,path:rel(file),text});
  }
  // Ready may have many versions; keep the newest lexical version per chapter.
  const byChapter=new Map();
  for(const row of rows.sort((a,b)=>a.chapter-b.chapter||a.path.localeCompare(b.path,'vi'))) byChapter.set(row.chapter,row);
  return [...byChapter.values()].sort((a,b)=>a.chapter-b.chapter);
}

function aggregateFingerprint(analyses) {
  const metricKeys=[
    'lexicalDiversity','meanSentenceWords','medianSentenceWords','p90SentenceWords',
    'meanParagraphWords','p90ParagraphWords','dialogueParagraphRatio','questionRate','exclamationRate','ellipsisPer1kWords'
  ];
  const metrics={};
  for(const key of metricKeys) {
    const values=analyses.map((x)=>Number(x.metrics[key]??0));
    metrics[key]={mean:round(mean(values)),stddev:round(stddev(values)),min:round(Math.min(...values,0)),max:round(Math.max(...values,0))};
  }
  return {
    schemaVersion:'1.0',
    generatedAt:nowIso(),
    chapterCount:analyses.length,
    chapterRange:analyses.length?{from:Math.min(...analyses.map((x)=>x.chapter)),to:Math.max(...analyses.map((x)=>x.chapter))}:null,
    metrics,
  };
}

function styleFinding(severity,code,message,details={}) {
  return {severity,code,message,details};
}

export async function buildStyleFingerprint({source='ready',from=1,to=null,save=true}={}) {
  const rows=await collectProseForStyle({source,from,to});
  const analyses=rows.map((row)=>analyzeProseStyle(row.text,{path:row.path,chapter:row.chapter}));
  const fingerprint=aggregateFingerprint(analyses);
  fingerprint.source=source;
  fingerprint.files=analyses.map((x)=>({chapter:x.chapter,path:x.path,hash:x.hash}));
  if(save) {
    await ensureDir(path.dirname(STYLE_STATE));
    await writeJson(STYLE_STATE,fingerprint);
  }
  return fingerprint;
}

export async function styleAudit({source='ready',from=1,to=null,save=true}={}) {
  const rows=await collectProseForStyle({source,from,to});
  const analyses=rows.map((row)=>analyzeProseStyle(row.text,{path:row.path,chapter:row.chapter}));
  const fingerprint=aggregateFingerprint(analyses);
  const findings=[];

  for(const row of analyses) {
    for(const rep of row.repeatedEightGrams.filter((x)=>x.count>=3)) {
      findings.push(styleFinding('warning','INTRA_CHAPTER_PHRASE_REPEAT',`Chương ${row.chapter} lặp cụm 8 từ ${rep.count} lần.`,{chapter:row.chapter,path:row.path,phrase:rep.value,count:rep.count}));
    }
    if (row.metrics.paragraphs>=8 && row.metrics.dialogueParagraphRatio<0.04) {
      findings.push(styleFinding('info','LOW_DIALOGUE_RATIO',`Chương ${row.chapter} gần như không có đoạn thoại; kiểm tra có phù hợp mục đích cảnh không.`,{chapter:row.chapter,path:row.path,ratio:row.metrics.dialogueParagraphRatio}));
    }
  }

  const sentenceMap=new Map();
  for(const row of analyses) {
    for(const sentence of new Set(row.normalizedSentences)) {
      const list=sentenceMap.get(sentence)??[];
      list.push({chapter:row.chapter,path:row.path});
      sentenceMap.set(sentence,list);
    }
  }
  for(const [sentence,occurrences] of sentenceMap) {
    const chapters=[...new Set(occurrences.map((x)=>x.chapter))];
    if (chapters.length>=2 && sentence.length>=42) {
      findings.push(styleFinding('warning','CROSS_CHAPTER_SENTENCE_REPEAT',`Một câu gần như nguyên vẹn lặp ở ${chapters.length} chương.`,{chapters,paths:occurrences.map((x)=>x.path),sentence:sentence.slice(0,180)}));
    }
  }

  const crossSix=new Map();
  for(const row of rows) {
    const grams=new Set(ngrams(words(row.text),6));
    for(const gram of grams) {
      const list=crossSix.get(gram)??[];
      list.push(row.chapter);
      crossSix.set(gram,list);
    }
  }
  for(const [phrase,chapters] of crossSix) {
    const uniq=[...new Set(chapters)];
    if(uniq.length>=3) findings.push(styleFinding('info','CROSS_CHAPTER_PHRASE_REPEAT',`Cụm 6 từ xuất hiện ở ${uniq.length} chương.`,{phrase,chapters:uniq}));
  }

  if (analyses.length>=5) {
    for(const row of analyses) {
      for(const key of ['meanSentenceWords','meanParagraphWords','dialogueParagraphRatio']) {
        const values=analyses.map((x)=>Number(x.metrics[key]??0));
        const m=mean(values), sd=stddev(values);
        if(sd>0 && Math.abs(Number(row.metrics[key])-m)>2.6*sd) {
          findings.push(styleFinding('info','STYLE_OUTLIER',`Chương ${row.chapter} lệch fingerprint ở ${key}.`,{chapter:row.chapter,path:row.path,metric:key,value:row.metrics[key],mean:round(m),stddev:round(sd)}));
        }
      }
    }
  }

  const report={
    schemaVersion:'1.0',
    generatedAt:nowIso(),
    source,
    range:rows.length?{from:Math.min(...rows.map((x)=>x.chapter)),to:Math.max(...rows.map((x)=>x.chapter))}:null,
    chapterCount:rows.length,
    fingerprint,
    analyses:analyses.map((x)=>({chapter:x.chapter,path:x.path,hash:x.hash,metrics:x.metrics,repeatedOpenings:x.repeatedOpenings,repeatedSixGrams:x.repeatedSixGrams,repeatedEightGrams:x.repeatedEightGrams})),
    findings:findings.slice(0,300),
    counts:{
      critical:findings.filter((x)=>x.severity==='critical').length,
      warnings:findings.filter((x)=>x.severity==='warning').length,
      info:findings.filter((x)=>x.severity==='info').length,
    }
  };
  if(save) {
    await ensureDir(STYLE_REPORT_ROOT);
    const file=path.join(STYLE_REPORT_ROOT,`style-audit-${Date.now()}.json`);
    await writeJson(file,report);
    report.reportFile=rel(file);
    await ensureDir(path.dirname(STYLE_STATE));
    await writeJson(STYLE_STATE,{...fingerprint,source,files:analyses.map((x)=>({chapter:x.chapter,path:x.path,hash:x.hash}))});
  }
  return report;
}
