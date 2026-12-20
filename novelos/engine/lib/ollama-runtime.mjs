import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RUNTIME, atomicWrite, ensureDir, loadConfig, nowIso, readJson, rel, safeResolve, writeJson
} from '@novelos/root/engine/lib/core.mjs';
import { buildStoryIndex, currentChapterCard, prepareStoryTask, settleStoryTask, storyTaskStatus, syncStoryKnowledge } from '@novelos/root/engine/lib/story-runtime.mjs';
import { approveChapterPlan, approvedChapterCard, saveChapterPlanProposal } from '@novelos/root/engine/lib/author-flow-runtime.mjs';
import { aiStatus, aiStructured, aiVietnameseChat, resolveAiTaskConfig } from '@novelos/root/engine/lib/ai-provider-runtime.mjs';
import { syncChapterStateTimeline } from '@novelos/root/engine/lib/derived-sync-runtime.mjs';
import { emitProgress } from '@novelos/root/engine/lib/progress-runtime.mjs';
import {
  outlineGraphStatus, sourceRefsForCanonNodeIds, storyGraphStatus
} from '@novelos/root/engine/lib/story-graph-runtime.mjs';
import { selectStrategicOutlineNodeIds } from '@novelos/root/engine/lib/story-graph-context.mjs';
import { requireApprovedOutlineNodes } from '@novelos/root/engine/lib/ai-approved-outline-gate.mjs';
import { proseReviewCycleEvidence, maxAiCriticReviserPasses, needsAiProseRevision } from '@novelos/root/engine/lib/ai-prose-review-cycle.mjs';
import { finalizeProseWithRollback } from '@novelos/root/engine/lib/vietnamese-final-pass.mjs';
import { approveOutlineProposal, readOutlineProposal, saveOutlineProposal } from '@novelos/root/engine/lib/outline-proposal-runtime.mjs';
import {
  LIVING_OUTLINE_GENERATION_SCHEMA,
  createLivingOutlineSession,
  markLivingOutlineApproved,
  markLivingOutlineEngineered,
  readLivingOutlineSession,
  saveLivingOutlineSession,
  selectLivingOutlineCandidate,
} from '@novelos/root/engine/lib/living-outline-runtime.mjs';
import {
  chapterListContextBudget,
  estimatePromptTokens,
  fitChapterListContext,
  outlineNodesForPrompt,
  selectChapterListPromptProfile,
  splitChapterRange,
} from '@novelos/root/engine/lib/chapter-list-batching.mjs';
import { readChapterScenePlan, sceneCursorEnvelope } from '@novelos/root/engine/lib/scene-plan-runtime.mjs';
import { createFictionCriticReport, createWritingEvaluationTemplate } from '@novelos/root/engine/lib/writing-runtime.mjs';
import { AUTHOR_COLLABORATION_CONTRACT } from '@novelos/root/shared/author-collaboration-contract.mjs';

const OLLAMA_RUNS = path.join(RUNTIME, 'runtime', 'ollama-runs');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = process.env.NOVEL_OS_APP_ROOT
  ? path.resolve(process.env.NOVEL_OS_APP_ROOT)
  : path.resolve(HERE, '../..');
const STORY_WORKFLOW_PROMPT_ROOT = path.join(APP_ROOT, 'prompts', 'story-workflow');
export const PROSE_ONLY_REVISION_CONTRACT = 'Chỉ sửa prose: giữ canon, sự kiện, POV knowledge, chronology, quan hệ/xưng hô, trạng thái sức mạnh-tài nguyên và required outcome. Nếu cần đổi event/fact/hook, dừng và yêu cầu continuity rewrite có snapshot thay vì âm thầm đổi.';
export const VIETNAMESE_CRITIC_CAPABILITY_CONTRACT = 'Trong mode DIAGNOSE, kiểm tra chất lượng tiếng Việt, register, xưng hô, nhịp câu, tham chiếu mơ hồ, lặp và dấu câu; chỉ ghi nhận lỗi có bằng chứng, không tự viết lại.';
export const VIETNAMESE_REVISER_CAPABILITY_CONTRACT = 'Trong mode REWRITE, áp dụng các phát hiện tiếng Việt đã được chấp nhận. Giữ nguyên canon, sự kiện, POV knowledge, chronology, quan hệ/xưng hô, register dự án, trạng thái sức mạnh-tài nguyên và required outcome; chỉ sửa độ tự nhiên tiếng Việt, nhịp câu, tham chiếu mơ hồ, lặp và dấu câu.';
export const WRITE_CHAPTER_QUALITY_OWNERSHIP = Object.freeze({
  critic:Object.freeze({mode:'DIAGNOSE',vietnameseCapability:false}),
  reviser:Object.freeze({mode:'REWRITE',vietnameseCapability:false}),
  vietnameseFinal:Object.freeze({mode:'POLISH',lastMutatingSkill:true}),
  independentVietnameseStage:true,
});

export function createOllamaWritingEvaluation({
  taskId,
  dimensionStatus,
  criticModel,
  segment,
  sourceHash,
  knowledgeVersion,
  critic={},
}={}) {
  const evaluation=createWritingEvaluationTemplate({
    freshness:{sourceHash,knowledgeVersion},
  });
  return {
    ...evaluation,
    taskId,
    overall:dimensionStatus,
    dimensions:{
      continuity:{status:dimensionStatus,note:`Critic ${criticModel}; file ${segment}.`},
      scenePurpose:{status:dimensionStatus,note:'Đánh giá chunk prose theo Scene/Beat narrative cursor hiện tại.'},
      characterAgency:{status:dimensionStatus,note:'Đánh giá trên prose file hiện tại.'},
      genreFit:{status:dimensionStatus,note:'Đánh giá trên prose file hiện tại.'},
    },
    notes:Array.isArray(critic?.issues)?critic.issues.map(String):[],
    generatedAt:nowIso(),
  };
}

async function storyWorkflowPrompt(name) {
  return fsp.readFile(path.join(STORY_WORKFLOW_PROMPT_ROOT, name), 'utf8');
}

function taskConfig(config, task, args = {}) {
  return resolveAiTaskConfig(config, task, {
    ...(args.provider ? { provider: String(args.provider) } : {}),
    ...(args.apiKey ? { apiKey: String(args.apiKey) } : {}),
    ...(args.model ? { model: String(args.model) } : {}),
  });
}

export async function ollamaStatus() {
  return aiStatus();
}

function chapterId(chapter){return `chapter-${String(chapter).padStart(4,'0')}`;}
function displayChapter(chapter){return String(chapter).padStart(3,'0');}
function indexChapter(chapter){return String(chapter).padStart(5,'0');}
function segmentIndex(value){return String(value).padStart(2,'0');}
function slugVietnamese(value){
  return String(value||'chuong-moi').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,(m)=>m==='Đ'?'D':'d')
    .replace(/[^A-Za-z0-9]+/g,'-').replace(/^-+|-+$/g,'').replace(/-+/g,'-') || 'chuong-moi';
}
function countWords(text){return String(text).trim().split(/\s+/u).filter(Boolean).length;}

function emitAiUsages(stage, result, meta = {}) {
  const rows = Array.isArray(result?.usages) ? result.usages : result?.usage ? [result.usage] : [];
  for (let index = 0; index < rows.length; index += 1) {
    const usage = rows[index];
    if (!usage) continue;
    emitProgress(stage, '', {
      kind: 'usage',
      model: usage.model,
      numCtx: usage.contextWindowTokens,
      usage: {
        ...usage,
        id: `${process.env.NOVEL_OS_AI_JOB_ID ?? 'direct'}-${stage}-${Date.now()}-${index + 1}`,
        at: nowIso(),
        stage,
        languageRepaired: Boolean(result?.languageRepaired),
        ...meta,
      },
    });
  }
}
function sanitizeMarkdown(content, chapter, title){
  let text=String(content??'').trim();
  text=text.replace(/^```(?:markdown|md)?\s*/i,'').replace(/\s*```$/,'').trim();
  const firstHeading=text.search(/^#\s+/m);
  if(firstHeading>0) text=text.slice(firstHeading).trim();
  const expected=`# Chương ${displayChapter(chapter)} - ${title}`;
  if(!/^#\s+/m.test(text)) text=`${expected}\n\n${text}`;
  else text=text.replace(/^#\s+.*$/m,expected);
  return `${text.trim()}\n`;
}

const SCENE_PLAN_SCHEMA={
  type:'object',
  required:['sceneGoal','pov','beats','continuityChecks','styleRisks','segmentEnding'],
  properties:{
    sceneGoal:{type:'string'},
    sceneId:{type:'string'},
    currentBeatId:{type:'string'},
    beatsToAdvance:{type:'array',items:{type:'string'},maxItems:6},
    stopBeforeBeatId:{type:'string'},
    pov:{type:'string'},
    beats:{type:'array',items:{type:'string'},minItems:1,maxItems:10},
    continuityChecks:{type:'array',items:{type:'string'},maxItems:12},
    styleRisks:{type:'array',items:{type:'string'},maxItems:12},
    segmentEnding:{type:'string'}
  }
};

const CRITIC_SCHEMA={
  type:'object',
  required:['pass','severity','issues','strengths','revisionInstructions'],
  properties:{
    pass:{type:'boolean'},
    severity:{type:'string',enum:['none','minor','major','critical']},
    issues:{type:'array',items:{type:'string'},maxItems:20},
    strengths:{type:'array',items:{type:'string'},maxItems:10},
    revisionInstructions:{type:'array',items:{type:'string'},maxItems:15}
  }
};

const CHAPTER_SEED_SCHEMA={
  type:'object',
  required:['title','summary','pov','constraints','avoid','outlineNodeIds','canonNodeIds'],
  properties:{
    title:{type:'string'},
    summary:{type:'string'},
    pov:{type:'string'},
    purpose:{type:'string'},
    beats:{type:'array',items:{type:'string'},maxItems:8},
    ending:{type:'string'},
    constraints:{type:'array',items:{type:'string'},maxItems:12},
    continuityChecks:{type:'array',items:{type:'string'},maxItems:12},
    avoid:{type:'array',items:{type:'string'},maxItems:10},
    outlineNodeIds:{type:'array',minItems:1,items:{type:'string'}},
    canonNodeIds:{type:'array',maxItems:16,items:{type:'string'}}
  }
};

const CHAPTER_SUMMARY_SCHEMA={type:'object',required:['summary'],properties:{summary:{type:'string'}}};

const NEXT_OUTLINE_SCHEMA={
  type:'object',
  required:[
    'suggestedId','title','story','decisiveChoice','consequence','carryover','canonNodeIds',
  ],
  properties:{
    suggestedId:{type:'string'},title:{type:'string'},story:{type:'string'},
    decisiveChoice:{type:'string'},consequence:{type:'string'},carryover:{type:'string'},
    canonNodeIds:{type:'array',maxItems:16,items:{type:'string'}},
  },
};

function systemContract() {
  return `Bạn là Story Runtime của NovelOS, chuyên truyện tiên hiệp tiếng Việt. MỌI đầu ra ngôn ngữ tự nhiên phải là tiếng Việt có dấu; không trả tiêu đề/tóm tắt/POV/nhận xét bằng tiếng Anh.\n\n${AUTHOR_COLLABORATION_CONTRACT}\n\nQuyền hạn:\n- Repo/context được cung cấp là nguồn sự thật.\n- Không tự tạo canon mới để vá chỗ thiếu.\n- Không sửa canon, outline, character source hay narrative state.\n- Chỉ tạo artifact đề xuất hoặc prose Raw để tác giả review.\n- Văn xuôi phải tự nhiên bằng tiếng Việt, tránh văn wiki, văn hệ thống, thuyết minh cơ chế và Hán Việt nặng không cần thiết.\n- Nếu context mâu thuẫn hoặc thiếu dữ kiện quyết định, phải giữ phương án bảo thủ thay vì bịa.\n`;
}

async function writeRunArtifact(runId, name, value) {
  const dir=path.join(OLLAMA_RUNS,runId);
  await ensureDir(dir);
  const file=path.join(dir,name);
  if(typeof value==='string') await atomicWrite(file,value.endsWith('\n')?value:`${value}\n`);
  else await writeJson(file,value);
  return rel(file);
}

async function assertTaskModelReady(cfg) {
  const status=await aiStatus({provider:cfg.provider,apiKey:cfg.apiKey,model:cfg.model,baseUrl:cfg.baseUrl,numCtx:cfg.numCtx});
  if(!status.available) {
    const error=new Error(`AI provider chưa sẵn sàng cho ${cfg.model}: ${status.error ?? 'chưa cấu hình/kết nối'}`);
    error.code='AI_PROVIDER_NOT_READY';
    error.details=status.details ?? status;
    throw error;
  }
  if(cfg.provider==='ollama' && !status.modelInstalled) throw new Error(`Model được gán cho tác vụ chưa có trong Ollama: ${cfg.model}`);
}

async function walkMarkdown(dir) {
  if(!fs.existsSync(dir)) return [];
  const out=[]; const stack=[dir];
  while(stack.length){
    const current=stack.pop();
    for(const entry of await fsp.readdir(current,{withFileTypes:true})){
      const full=path.join(current,entry.name);
      if(entry.isDirectory()) stack.push(full);
      else if(entry.isFile() && entry.name.toLowerCase().endsWith('.md')) out.push(full);
    }
  }
  return out;
}

async function proseFilePolicy() {
  const fallback={minWords:1500,maxWords:1700,source:'canon-default'};
  const canon=safeResolve('canon');
  for(const file of await walkMarkdown(canon)){
    let text='';
    try { text=await fsp.readFile(file,'utf8'); } catch { continue; }
    if(!/(file prose|mỗi file prose|file cùng chương)/i.test(text)) continue;
    const normalized=text.replace(/[.\s](?=\d{3}\b)/g,'');
    const match=normalized.match(/(?:mỗi\s+)?file\s+prose[\s\S]{0,180}?(\d{3,4})\s*[–—-]\s*(\d{3,4})\s*từ/i);
    if(match){
      const minWords=Number(match[1]),maxWords=Number(match[2]);
      if(minWords>=500 && maxWords>=minWords) return {minWords,maxWords,source:rel(file)};
    }
  }
  return fallback;
}

function segmentNumberFromName(name) {
  const m=String(name).match(/(?:--|-)(\d{2,3})\.md$/i);
  return m?Number(m[1]):0;
}

async function chapterFiles(rootRelative, chapter) {
  const dir=safeResolve(String(rootRelative).replace(/[\\/]+$/,''));
  if(!fs.existsSync(dir)) return [];
  const rows=[];
  for(const entry of await fsp.readdir(dir,{withFileTypes:true})){
    if(!entry.isFile() || !entry.name.toLowerCase().endsWith('.md')) continue;
    const match=entry.name.match(/(?:Chuong-|chapter[-_]?)(\d+)/i);
    if(!match || Number(match[1])!==Number(chapter)) continue;
    rows.push({name:entry.name,file:path.join(dir,entry.name),relative:rel(path.join(dir,entry.name)),segment:segmentNumberFromName(entry.name)});
  }
  return rows.sort((a,b)=>(a.segment||1)-(b.segment||1)||a.name.localeCompare(b.name));
}

function stripLeadingChapterHeading(content) {
  return String(content ?? '').replace(/^#\s+Chương\s+\d+[^\n]*\n+/iu,'').trim();
}

function mergeRawBodies(bodies) {
  const out=[];
  for(const source of bodies.map((value)=>String(value??'').trim()).filter(Boolean)) {
    if(!out.length) { out.push(source); continue; }
    const previous=out[out.length-1].split(/\n\s*\n/u);
    const current=source.split(/\n\s*\n/u);
    const previousTail=String(previous.at(-1)??'').trim();
    const currentHead=String(current[0]??'').trim();
    // Segment mới có thể lặp nguyên paragraph cuối segment trước để nối cảnh.
    // Chỉ loại bỏ overlap giống hệt ở biên; không fuzzy-dedupe prose.
    if(previousTail && previousTail===currentHead) current.shift();
    const rest=current.join('\n\n').trim();
    if(rest) out.push(rest);
  }
  return out.join('\n\n');
}

function titleFromMarkdown(content, fallback='Chương mới') {
  return String(content ?? '').normalize('NFC').match(/^#\s+Chương\s+\d+\s*(?:[-–—:]\s*)?(.+?)\s*$/mi)?.[1]?.trim() || fallback;
}

async function writeCanonicalDraft(config, chapter, title, content) {
  const draftRoot=String(config.writingRuntime?.draftChapterRoot ?? 'manuscript/drafts').replace(/[\\/]+$/,'');
  const current=await chapterFiles(draftRoot,chapter);
  const canonical=`${draftRoot}/${indexChapter(chapter)}_Chuong-${chapter}-${slugVietnamese(title)}.md`;
  const target=safeResolve(canonical);
  await ensureDir(path.dirname(target));
  await atomicWrite(target,`${String(content ?? '').normalize('NFC').trim()}\n`);
  for(const row of current) if(row.relative!==canonical) await fsp.rm(row.file,{force:true});
  return canonical;
}

async function rebuildDraftFromRaw(config, chapter, titleFallback='Chương mới') {
  const rawRoot=String(config.writingRuntime?.rawChapterRoot ?? 'manuscript/raw');
  const raws=await chapterFiles(rawRoot,chapter);
  if(!raws.length) throw new Error(`Chương ${chapter} chưa có Raw để dựng Draft.`);
  const chunks=[];
  for(const row of raws) chunks.push((await fsp.readFile(row.file,'utf8')).normalize('NFC'));
  const rawTitle=titleFromMarkdown(chunks[0],titleFallback);
  const preferred=String(titleFallback??'').normalize('NFC').trim();
  const title=preferred && preferred!=='Chương mới' && !/^Chương\s+\d+$/iu.test(preferred) ? preferred : rawTitle;
  // Raw giữ nguyên lịch sử prose, còn tiêu đề Draft theo chapter card hiện hành để reset
  // không hồi sinh title cũ sau một lần rename registry.
  const bodies=chunks.map(stripLeadingChapterHeading).filter(Boolean);
  const mergedBody=mergeRawBodies(bodies);
  const merged=[`# Chương ${String(chapter).padStart(3,'0')} - ${title}`,mergedBody].filter(Boolean).join('\n\n');
  const draftRelative=await writeCanonicalDraft(config,chapter,title,merged);
  return {draftRelative,raws,title};
}

async function appendRawToWorkingDraft(config, chapter, title, rawContent, {rebuild=false}={}) {
  const draftRoot=String(config.writingRuntime?.draftChapterRoot ?? 'manuscript/drafts');
  const drafts=await chapterFiles(draftRoot,chapter);
  if(rebuild || !drafts.length) return rebuildDraftFromRaw(config,chapter,title);
  const latest=drafts[drafts.length-1];
  const working=(await fsp.readFile(latest.file,'utf8')).normalize('NFC').trim();
  const addition=stripLeadingChapterHeading(rawContent);
  const merged=addition ? `${working}\n\n${addition}` : working;
  const draftRelative=await writeCanonicalDraft(config,chapter,title,merged);
  return {draftRelative,raws:await chapterFiles(String(config.writingRuntime?.rawChapterRoot ?? 'manuscript/raw'),chapter),title};
}

async function consolidateLegacyDrafts(config, chapter, titleFallback='Chương mới') {
  const draftRoot=String(config.writingRuntime?.draftChapterRoot ?? 'manuscript/drafts');
  const drafts=await chapterFiles(draftRoot,chapter);
  if(drafts.length<=1) return drafts[0] ?? null;
  const canonical=drafts.filter((row)=>!row.segment).sort((a,b)=>b.name.localeCompare(a.name,'vi'))[0] ?? null;
  if(canonical) {
    // Nếu đã có working Draft không segment, đó là bản tác giả đang sửa. Không ghép lại legacy segment vì có thể nhân đôi nội dung.
    const content=(await fsp.readFile(canonical.file,'utf8')).normalize('NFC');
    const title=titleFromMarkdown(content,titleFallback);
    const draftRelative=await writeCanonicalDraft(config,chapter,title,content);
    return (await chapterFiles(draftRoot,chapter)).find((row)=>row.relative===draftRelative) ?? null;
  }
  const chunks=[];
  for(const row of drafts) chunks.push((await fsp.readFile(row.file,'utf8')).normalize('NFC'));
  const title=titleFromMarkdown(chunks[0],titleFallback);
  const merged=[chunks[0].trim(),...chunks.slice(1).map(stripLeadingChapterHeading).filter(Boolean)].join('\n\n');
  const draftRelative=await writeCanonicalDraft(config,chapter,title,merged);
  return (await chapterFiles(draftRoot,chapter)).find((row)=>row.relative===draftRelative) ?? null;
}

async function priorSegmentContext(config,chapter) {
  const draftRoot=String(config.writingRuntime?.draftChapterRoot ?? 'manuscript/drafts');
  const rawRoot=String(config.writingRuntime?.rawChapterRoot ?? 'manuscript/raw');
  const draft=await chapterFiles(draftRoot,chapter);
  const raw=await chapterFiles(rawRoot,chapter);
  if(!raw.length && !draft.length) return {count:0,nextSegment:1,tail:'',files:[]};
  const tailSource=draft.length ? draft[draft.length-1] : raw[raw.length-1];
  const text=await fsp.readFile(tailSource.file,'utf8');
  const nextSegment=raw.length ? Math.max(...raw.map((r)=>r.segment||1))+1 : 1;
  return {count:raw.length,nextSegment,tail:text.slice(-6500),files:raw.map((r)=>r.relative)};
}

function fitContext(text,cfg,reserveChars=7000){
  const raw=String(text??'');
  const maxChars=Math.max(10000,Math.floor(Number(cfg.numCtx??8192)*3-reserveChars));
  if(raw.length<=maxChars) return raw;
  const head=Math.floor(maxChars*0.72),tail=maxChars-head;
  return `${raw.slice(0,head)}

--- CONTEXT ĐÃ RÚT GỌN THEO ROUTE ${cfg.numCtx} TOKENS ---

${raw.slice(-tail)}`;
}

function writerInstruction({chapter,title,instruction,plan,sceneEnvelope,policy,segment,previousTail}) {
  return `Viết FILE ${segmentIndex(segment)} của Chương ${chapter}: “${title}”. Đây là một file prose của cùng chương logic, KHÔNG phải mặc định toàn bộ chương.\n\nYêu cầu bắt buộc:\n- Heading đầu tiên chính xác: # Chương ${displayChapter(chapter)} - ${title}\n- File hoàn chỉnh ${policy.minWords}–${policy.maxWords} từ tiếng Việt theo canon (${policy.source}).\n- Nếu chương còn diễn biến sau file này, dừng ở một biên cảnh/nhịp tự nhiên để file kế tiếp nối tiếp. Không ép kết chương.\n- Nếu đây là file nối tiếp, mở đúng khoảnh khắc file trước dừng; không time skip, không recap dài, không reset trạng thái.\n- Bám chapter card, continuity, canon và Writing Intelligence trong context.\n- Không thêm giải thích hay bình luận ngoài prose.\n\nÝ tác giả bổ sung: ${instruction || 'Không có.'}\n\nSCENE / BEAT NARRATIVE CURSOR (có thẩm quyền; prose file không phải scene):\n${JSON.stringify(sceneEnvelope,null,2)}\n\nKế hoạch CHUNK prose hiện tại (chỉ là cách chia output trong scene):\n${JSON.stringify(plan,null,2)}\n\nĐUÔI FILE TRƯỚC (nếu có, chỉ để nối mạch):\n${previousTail || 'Đây là file đầu của chương.'}\n`;
}


const CHAPTER_LIST_SCHEMA={
  type:'object',
  required:['rows'],
  properties:{
    rows:{
      type:'array',
      minItems:1,
      maxItems:80,
      items:{
        type:'object',
        required:['chapter','title','summary','pov','ending','constraints','outlineNodeIds','canonNodeIds'],
        properties:{
          chapter:{type:'integer'}, title:{type:'string'}, summary:{type:'string'}, pov:{type:'string'},
          purpose:{type:'string'}, dramaticFunction:{type:'string'}, nearDesire:{type:'string'}, conflict:{type:'string'},
          turningPoint:{type:'string'}, choice:{type:'string'}, price:{type:'string'}, entryState:{type:'string'}, exitState:{type:'string'},
          relationshipMovement:{type:'string'}, subplotMovement:{type:'string'}, readerQuestion:{type:'string'},
          ending:{type:'string'}, constraints:{type:'string'}, outlineNodeIds:{type:'array',minItems:1,items:{type:'string'}},
          canonNodeIds:{type:'array',maxItems:16,items:{type:'string'}}
        }
      }
    }
  }
};

function chapterListBatchSchema(maxRows) {
  return {
    ...CHAPTER_LIST_SCHEMA,
    properties:{
      ...CHAPTER_LIST_SCHEMA.properties,
      rows:{...CHAPTER_LIST_SCHEMA.properties.rows,maxItems:Math.max(1,Number(maxRows)||1)},
    },
  };
}

function chapterListBatchMessages({profile,batch,prepared,selectedOutlineNodes,instruction,previousRows,context,workflowPrompt}) {
  const previous = previousRows.length ? JSON.stringify(previousRows) : 'Không có; đây là batch đầu.';
  return [
    {role:'system',content:`${systemContract()}${workflowPrompt}\n\n${profile.systemInstruction}`},
    {role:'user',content:`Tạo danh sách Chương ${batch.from}-${batch.to}. ${profile.requestRules}\n${CHAPTER_LIST_CRAFT_CONTRACT}\nKhông đổi canon. Không tạo chương ngoài batch hiện tại. canonNodeIds chỉ ghi canon thực sự dùng trong từng card, chỉ lấy từ GRAPH CONTEXT ENVELOPE; mảng rỗng là hợp lệ.\n\nGRAPH CONTEXT ENVELOPE:\n${JSON.stringify(prepared.graphContextEnvelope)}\n\nALLOWED OUTLINE NODES:\n${JSON.stringify(selectedOutlineNodes)}\n\nCHAPTER CARDS CUỐI BATCH TRƯỚC (chỉ để nối mạch):\n${previous}\n\nYÊU CẦU TÁC GIẢ:\n${instruction||'Không có.'}\n\nCONTEXT:\n${context}`},
  ];
}

export async function generateChapterListWithOllama(args={}) {
  const config=await loadConfig();
  const cfg=taskConfig(config,'chapterList',args);
  const from=Math.max(1,Number(args.from ?? args.start ?? 1));
  const to=Math.max(from,Number(args.to ?? args.end ?? Math.min(from+9,from+19)));
  const instruction=String(args.instruction ?? args.query ?? '').trim();
  const workflowPrompt=await storyWorkflowPrompt('40-level3-to-chapter-list.md');
  emitProgress('sync','Đồng bộ source trước khi đề xuất danh sách chương.',{model:cfg.model,numCtx:cfg.numCtx,task:'chapterList'});
  await syncStoryKnowledge({force:false,reason:'before-chapter-list'});
  const [outlineGraph,graph]=await Promise.all([outlineGraphStatus(),storyGraphStatus()]);
  const requestedNodeIds=String(args.outlineNodeIds ?? args.outlineNodes ?? args.outlineNodeId ?? '')
    .split(/[,;\s]+/).map((value)=>value.trim()).filter(Boolean);
  const readySet=new Set(outlineGraph.readyNodeIds ?? []);
  if(requestedNodeIds.length) requireApprovedOutlineNodes({operation:'chapterize',outlineGraph,outlineNodeIds:requestedNodeIds});
  await assertTaskModelReady(cfg);
  const profile=selectChapterListPromptProfile(cfg.numCtx);
  const batches=splitChapterRange(from,to,profile.maxChaptersPerBatch);
  const rows=[];
  const taskIds=[];
  const graphContextEnvelopes=[];
  emitProgress('chapter-list',`Đã chọn prompt ${profile.id}; chia ${batches.length} batch để giữ context an toàn.`,{model:cfg.model,numCtx:cfg.numCtx,from,to,promptProfile:profile.id,batchCount:batches.length});
  for(let batchIndex=0;batchIndex<batches.length;batchIndex+=1) {
    const batch=batches[batchIndex];
    const selectedNodeIds=requireApprovedOutlineNodes({
      operation:`chapterize Chương ${batch.from}-${batch.to}`,
      outlineGraph,
      outlineNodeIds:selectStrategicOutlineNodeIds({outlineGraph,graph,from:batch.from,to:batch.to,requestedNodeIds}),
    });
    const selectedOutlineNodes=outlineNodesForPrompt(
      (outlineGraph.nodes ?? []).filter((node)=>selectedNodeIds.includes(node.id)),
      profile,
    );
    const prepared=await prepareStoryTask({
      task:'chapter_list_edit',from:batch.from,to:batch.to,
      budget:Math.max(8000,Math.floor(Number(cfg.numCtx??8192)*profile.taskBudgetRatio)),
      outlineNodeIds:selectedNodeIds,anchorNodeIds:selectedNodeIds,requireGraphContext:true,
      query:`Đề xuất danh sách Chương ${batch.from}-${batch.to}. ${instruction}`.trim(),
    });
    if(!prepared.ok) throw new Error(`NovelOS chưa dựng được context batch Chương ${batch.from}-${batch.to}: ${(prepared.blocked??[]).join(' | ')}`);
    const previousRows=rows.slice(-2);
    const schema=chapterListBatchSchema(batch.to-batch.from+1);
    const fixedMessages=chapterListBatchMessages({profile,batch,prepared,selectedOutlineNodes,instruction,previousRows,context:'',workflowPrompt});
    const fixedPrompt=`${fixedMessages.map((message)=>message.content).join('\n')}\n${JSON.stringify(schema)}\n${'x'.repeat(800)}`;
    const contextBudget=chapterListContextBudget({numCtx:cfg.numCtx,fixedPrompt,profile});
    const context=fitChapterListContext(await fsp.readFile(safeResolve(prepared.contextFile),'utf8'),contextBudget,cfg.numCtx);
    const estimatedPromptTokens=estimatePromptTokens(`${fixedPrompt}${context}`,profile.charsPerToken);
    const promptTokenBudget=Math.floor(Number(cfg.numCtx??8192)*profile.promptRatio);
    if(estimatedPromptTokens>promptTokenBudget) throw new Error(`Prompt batch Chương ${batch.from}-${batch.to} vượt ngân sách an toàn: ${estimatedPromptTokens}/${promptTokenBudget} tokens.`);
    emitProgress('chapter-list',`AI đang tạo batch ${batchIndex+1}/${batches.length}: Chương ${batch.from}-${batch.to}.`,{model:cfg.model,numCtx:cfg.numCtx,from:batch.from,to:batch.to,promptProfile:profile.id,batchIndex:batchIndex+1,batchCount:batches.length,contextChars:context.length,estimatedPromptTokens,promptTokenBudget});
    const result=await aiStructured({
      cfg,schema,temperature:cfg.temperature??0.35,language:'vi',
      messages:chapterListBatchMessages({profile,batch,prepared,selectedOutlineNodes,instruction,previousRows,context,workflowPrompt}),
    });
    emitAiUsages('chapter-list',result,{from:batch.from,to:batch.to,promptProfile:profile.id,batchIndex:batchIndex+1,batchCount:batches.length});
    const allowedCanonNodeIds=new Set(prepared.graphContextEnvelope?.canonNodeIds??[]);
    const batchRows=(result.value.rows??[]).map((row)=>({
      chapter:Number(row.chapter),title:String(row.title??'').normalize('NFC').trim(),summary:String(row.summary??'').normalize('NFC').trim(),
      pov:String(row.pov??'').normalize('NFC').trim(),purpose:String(row.purpose??row.dramaticFunction??'').normalize('NFC').trim(),
      ending:String(row.ending??'').normalize('NFC').trim(),constraints:String(row.constraints??'').normalize('NFC').trim(),
      dramaticFunction:String(row.dramaticFunction??row.purpose??'').normalize('NFC').trim(),
      nearDesire:String(row.nearDesire??'').normalize('NFC').trim(),conflict:String(row.conflict??'').normalize('NFC').trim(),
      turningPoint:String(row.turningPoint??row.choice??'').normalize('NFC').trim(),choice:String(row.choice??'').normalize('NFC').trim(),
      price:String(row.price??'').normalize('NFC').trim(),entryState:String(row.entryState??'').normalize('NFC').trim(),
      exitState:String(row.exitState??'').normalize('NFC').trim(),relationshipMovement:String(row.relationshipMovement??'').normalize('NFC').trim(),
      subplotMovement:String(row.subplotMovement??'').normalize('NFC').trim(),readerQuestion:String(row.readerQuestion??'').normalize('NFC').trim(),
      outlineNodeIds:Array.isArray(row.outlineNodeIds)?[...new Set(row.outlineNodeIds.map(String).filter((id)=>selectedNodeIds.includes(id)))]:[],
      canonNodeIds:Array.isArray(row.canonNodeIds)?[...new Set(row.canonNodeIds.map(String).filter(Boolean))]:[],
      enabled:true,sourcePath:null,
    })).filter((row)=>row.chapter>=batch.from&&row.chapter<=batch.to&&row.title);
    if(!batchRows.length) throw new Error(`AI không trả chapter card hợp lệ cho batch Chương ${batch.from}-${batch.to}.`);
    const unboundRows=batchRows.filter((row)=>!row.outlineNodeIds.length);
    if(unboundRows.length) {
      throw new Error(`AI_WORKFLOW_BLOCKED: chapter card must retain current approved outline provenance: ${unboundRows.map((row)=>row.chapter).join(', ')}.`);
    }
    const invalidCanonNodeIds=[...new Set(batchRows.flatMap((row)=>row.canonNodeIds).filter((id)=>!allowedCanonNodeIds.has(id)))];
    if(invalidCanonNodeIds.length) throw new Error(`Chapter list trả canon link ngoài graph context: ${invalidCanonNodeIds.join(', ')}.`);
    for(const row of batchRows) row.sourceRefs=sourceRefsForCanonNodeIds(graph,row.canonNodeIds);
    rows.push(...batchRows);
    taskIds.push(prepared.taskId);
    graphContextEnvelopes.push(prepared.graphContextEnvelope);
  }
  const unreadyReturned=[...new Set(rows.flatMap((row)=>row.outlineNodeIds).filter((id)=>!readySet.has(id)))];
  if(unreadyReturned.length) throw new Error(`AI_WORKFLOW_BLOCKED: chapter list tham chiếu outline chưa approve: ${unreadyReturned.join(', ')}.`);
  const file=path.join(RUNTIME,'plans','chapter-list','draft.json');
  const existing=fs.existsSync(file)?await readJson(file):{schemaVersion:'1.0',rows:[]};
  const byChapter=new Map((existing.rows??[]).map((row)=>[Number(row.chapter),row]));
  for(const row of rows) byChapter.set(row.chapter,row);
  const merged=[...byChapter.values()].sort((a,b)=>Number(a.chapter)-Number(b.chapter));
  await ensureDir(path.dirname(file));
  const graphContextEnvelope=graphContextEnvelopes.at(-1)??null;
  await writeJson(file,{schemaVersion:'1.2',updatedAt:nowIso(),sourceFingerprint:String(existing.sourceFingerprint??''),sourceTaskId:taskIds.at(-1)??null,sourceTaskIds:taskIds,graphContextEnvelope,rows:merged});
  emitProgress('completed',`Đã cập nhật Draft danh sách Chương ${from}-${to} qua ${batches.length} batch.`,{model:cfg.model,numCtx:cfg.numCtx,from,to,rowCount:rows.length,promptProfile:profile.id,batchCount:batches.length});
  return {ok:true,from,to,rowCount:rows.length,file:rel(file),rows,taskId:taskIds.at(-1)??null,taskIds,graphContextEnvelope,promptProfile:profile.id,batchCount:batches.length};
}

export async function prepareChapterPlanWithOllama(args={}) {
  const config=await loadConfig();
  const cfg=taskConfig(config,'chapterSeed',args);
  const workflowPrompt=await storyWorkflowPrompt('40-level3-to-chapter-list.md');
  emitProgress('sync','Đồng bộ source trước khi tạo card chương.',{model:cfg.model,numCtx:cfg.numCtx,task:'chapterSeed'});
  const sync=await syncStoryKnowledge({force:false,reason:'before-chapter-seed'});
  const storyStatus=await storyTaskStatus();
  const requested=Number(String(args.chapter ?? args.chapterId ?? '').match(/\d+/)?.[0] ?? 0);
  const chapter=requested || Number(storyStatus.lastCompletedChapter ?? 0)+1;
  const instruction=String(args.instruction ?? args.query ?? args.prompt ?? '').trim();
  const [{storyMap},outlineGraph,graph]=await Promise.all([
    buildStoryIndex({force:false}),
    outlineGraphStatus(),
    storyGraphStatus(),
  ]);
  const canonicalCard=storyMap.chapterCards.find((row)=>Number(row.chapter)===chapter) ?? null;
  if(canonicalCard){
    const outlineNodeIds=requireApprovedOutlineNodes({
      operation:`reuse chapter card Chương ${chapter}`,
      outlineGraph,
      outlineNodeIds:canonicalCard.outlineNodeIds,
    });
    emitProgress('completed',`Chapter list đã có Chương ${chapter}; dùng card canonical, không gọi AI tạo lại.`,{model:cfg.model,numCtx:cfg.numCtx,chapter,reusedCanonical:true});
    return {ok:true,chapter,reusedCanonical:true,status:'canonical',title:canonicalCard.title,pov:canonicalCard.pov??'',purpose:canonicalCard.plot??canonicalCard.summary??'',beats:[],ending:canonicalCard.ending??'',constraints:String(canonicalCard.constraints??'').split(/\s*;\s*/).filter(Boolean),continuityChecks:[],avoid:[],outlineNodeIds,canonNodeIds:canonicalCard.canonNodeIds??[],sourceRefs:canonicalCard.sourceRefs??{},file:canonicalCard.file,line:canonicalCard.line,route:{task:'chapterSeed',model:cfg.model,numCtx:cfg.numCtx}};
  }
  const requestedNodeIds=String(args.outlineNodeIds ?? args.outlineNodes ?? args.outlineNodeId ?? '').split(/[,;\s]+/).map((value)=>value.trim()).filter(Boolean);
  if(requestedNodeIds.length) requireApprovedOutlineNodes({operation:'create chapter seed',outlineGraph,outlineNodeIds:requestedNodeIds});
  const selectedNodeIds=requireApprovedOutlineNodes({
    operation:`create chapter seed for Chương ${chapter}`,
    outlineGraph,
    outlineNodeIds:selectStrategicOutlineNodeIds({outlineGraph,graph,from:chapter,to:chapter,requestedNodeIds}),
  });
  const selectedOutlineNodes=(outlineGraph.nodes??[]).filter((node)=>selectedNodeIds.includes(node.id));
  await assertTaskModelReady(cfg);
  emitProgress('context','Dựng context từ dàn ý, canon và chapter list hiện có.',{model:cfg.model,numCtx:cfg.numCtx,chapter});
  const prepared=await prepareStoryTask({
    task:'chapter_list_edit',from:chapter,to:chapter,
    outlineNodeIds:selectedNodeIds,anchorNodeIds:selectedNodeIds,requireGraphContext:true,
    query:`Đề xuất card tối thiểu có thể viết cho Chương ${chapter}: tiêu đề + tóm tắt/hướng chương. Chỉ dùng khi source chưa có chapter card. ${instruction}`.trim(),
  });
  if(!prepared.ok) throw new Error(`NovelOS chưa dựng được context kế hoạch: ${(prepared.blocked??[]).join(' | ')}`);
  const context=fitContext(await fsp.readFile(safeResolve(prepared.contextFile),'utf8'),cfg,6500);
  emitProgress('chapter-seed','AI đang đề xuất tiêu đề và tóm tắt chương bằng tiếng Việt.',{model:cfg.model,numCtx:cfg.numCtx,chapter});
  const result=await aiStructured({
    cfg,schema:CHAPTER_SEED_SCHEMA,temperature:cfg.temperature,
    messages:[
      {role:'system',content:`${systemContract()}${workflowPrompt}\n\nBạn là Chapter Seed Planner. Chỉ lập card từ ALLOWED OUTLINE NODES đã current + approved; không phát minh hard canon và không được bỏ provenance dàn ý. canonNodeIds chỉ ghi canon thực sự dùng, chỉ lấy từ GRAPH CONTEXT ENVELOPE; mảng rỗng là hợp lệ.`},
      {role:'user',content:`Chương ${chapter}.\n\nCARD CANONICAL (nếu có):\n${canonicalCard?JSON.stringify(canonicalCard,null,2):'Không có.'}\n\nGRAPH CONTEXT ENVELOPE:\n${JSON.stringify(prepared.graphContextEnvelope,null,2)}\n\nALLOWED OUTLINE NODES:\n${JSON.stringify(selectedOutlineNodes,null,2)}\n\nYÊU CẦU TÁC GIẢ:\n${instruction||'Không có.'}\n\nCONTEXT:\n${context}`}
    ]
  });
  emitAiUsages('chapter-seed', result, {chapter});
  result.value.outlineNodeIds=Array.isArray(result.value.outlineNodeIds)?[...new Set(result.value.outlineNodeIds.map(String).filter((id)=>selectedNodeIds.includes(id)))]:[];
  result.value.outlineNodeIds=requireApprovedOutlineNodes({operation:`save chapter seed for Chương ${chapter}`,outlineGraph,outlineNodeIds:result.value.outlineNodeIds});
  const allowedCanonNodeIds=new Set(prepared.graphContextEnvelope?.canonNodeIds??[]);
  result.value.canonNodeIds=Array.isArray(result.value.canonNodeIds)
    ? [...new Set(result.value.canonNodeIds.map(String).filter(Boolean))]
    : [];
  const invalidCanonNodeIds=result.value.canonNodeIds.filter((id)=>!allowedCanonNodeIds.has(id));
  if(invalidCanonNodeIds.length) throw new Error(`Chapter seed trả canon link ngoài graph context: ${invalidCanonNodeIds.join(', ')}.`);
  result.value.sourceRefs=sourceRefsForCanonNodeIds(graph,result.value.canonNodeIds);
  emitProgress('save','Lưu card đề xuất để tác giả duyệt.',{model:cfg.model,numCtx:cfg.numCtx,chapter});
  const saved=await saveChapterPlanProposal({chapter,plan:result.value,knowledgeVersion:sync.knowledgeVersion,instruction,sourceTaskId:prepared.taskId});
  emitProgress('completed','Đã tạo card chương đề xuất.',{model:cfg.model,numCtx:cfg.numCtx,chapter});
  return {...saved,route:{task:'chapterSeed',model:cfg.model,numCtx:cfg.numCtx}};
}

export async function approvePreparedChapterPlan(args={}) {
  const storyStatus=await storyTaskStatus();
  const requested=Number(String(args.chapter ?? args.chapterId ?? '').match(/\d+/)?.[0] ?? 0);
  const chapter=requested || Number(storyStatus.lastCompletedChapter ?? 0)+1;
  return approveChapterPlan({chapter});
}

function proposedOutlineNodeId(value,graph) {
  let id=String(value??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
    .toUpperCase().replace(/[^A-Z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,72);
  if (!id.startsWith('OUTLINE-')) id=`OUTLINE-${id||'ARC-MOI'}`;
  if ((graph?.nodes??[]).some((node)=>node.id===id)) id=`${id}-${String(Date.now()).slice(-6)}`;
  return id;
}

function currentOutlineAnchor(outlineGraph, requestedAnchor) {
  const fallbackAnchor=(outlineGraph.tailIds??[])[0]
    ?? (outlineGraph.nodes??[]).at(-1)?.id
    ?? null;
  const anchorNodeId=String(requestedAnchor??'').trim()||fallbackAnchor;
  const anchor=(outlineGraph.nodes??[]).find((node)=>node.id===anchorNodeId);
  if (!anchor && !anchorNodeId && !(outlineGraph.nodes??[]).length) return {anchorNodeId:'ROOT',anchor:null};
  if (!anchor) throw new Error('Không có node dàn ý active/tail hợp lệ để mở Living Outline.');
  return {anchorNodeId,anchor};
}

export async function generateLivingOutlineFuturesWithAi(args={}) {
  const config=await loadConfig();
  const cfg=taskConfig(config,'outline',args);
  emitProgress('sync','Đồng bộ source trước khi khám phá các causal futures.',{model:cfg.model,numCtx:cfg.numCtx,task:'outline'});
  await syncStoryKnowledge({force:false,reason:'before-living-outline-generation'});
  const [outlineGraph,graph]=await Promise.all([outlineGraphStatus(),storyGraphStatus()]);
  const {anchorNodeId,anchor}=currentOutlineAnchor(outlineGraph,args.anchorNodeId??args.outlineNodeId??args.nodeId);
  await assertTaskModelReady(cfg);
  const instruction=String(args.instruction??args.query??args.prompt??'').trim();
  const rootInsertion=anchorNodeId==='ROOT';
  const prepared=await prepareStoryTask({
    task:'outline_edit',outlineNodeIds:rootInsertion?[]:[anchorNodeId],anchorNodeIds:rootInsertion?[]:[anchorNodeId],requireGraphContext:!rootInsertion,
    query:`Living Outline: dựng current causal state, sinh 3–5 causal futures khác cấu trúc và so sánh route ${rootInsertion?'cho dàn ý gốc mới':`sau ${anchorNodeId}`}. ${instruction}`.trim(),
  });
  if (!prepared.ok) throw new Error(`NovelOS chưa dựng được context cho Living Outline: ${(prepared.blocked??[]).join(' | ')}`);
  const context=fitContext(await fsp.readFile(safeResolve(prepared.contextFile),'utf8'),cfg,10500);
  const generationPrompt=await storyWorkflowPrompt('05-current-state-to-living-futures.md');
  emitProgress('living-state','AI đang dựng causal state và các live vectors.',{model:cfg.model,numCtx:cfg.numCtx,anchorNodeId});
  const result=await aiStructured({
    cfg,schema:LIVING_OUTLINE_GENERATION_SCHEMA,temperature:Math.max(0.55,cfg.temperature??0.55),language:'vi',
    messages:[
      {role:'system',content:`${systemContract()}${generationPrompt}`},
      {role:'user',content:`ANCHOR OUTLINE NODE:\n${anchor?JSON.stringify(anchor,null,2):'Project chưa có outline node; đang khám phá root spine đầu tiên.'}\n\nGRAPH CONTEXT ENVELOPE:\n${JSON.stringify(prepared.graphContextEnvelope,null,2)}\n\nTARGET HORIZON / CHỈ THỊ TÁC GIẢ:\n${instruction||'Mở route nhân quả kế tiếp ở cùng độ phân giải với anchor.'}\n\nCONTEXT PACKAGE:\n${context}`},
    ],
  });
  emitAiUsages('living-futures',result,{anchorNodeId});
  const currentNext=(graph.edges??[]).find((edge)=>edge.kind==='sequence_next'&&edge.scope==='outline'&&edge.from===anchorNodeId)?.to??null;
  const anchorParentId=anchor ? String(anchor.parentId??anchor.data?.parentId??'').trim()||null : null;
  const session=createLivingOutlineSession({
    sessionId:`living-outline-${Date.now()}`,
    anchorNodeId,anchorNextNodeId:currentNext,parentNodeId:anchorParentId,
    knowledgeVersion:prepared.knowledgeVersion,graphGeneratedAt:graph.generatedAt,
    sourceTaskId:prepared.taskId,instruction,generation:result.value,createdAt:nowIso(),
  });
  await saveLivingOutlineSession(session);
  emitProgress('completed',`Đã tạo ${session.candidates.length} causal futures; tất cả vẫn NON_CANON.`,{model:cfg.model,numCtx:cfg.numCtx,anchorNodeId,sessionId:session.sessionId});
  return {ok:true,...session,route:{task:'outline',workflow:'living-outline-generation',model:cfg.model,numCtx:cfg.numCtx}};
}

export async function selectLivingOutlineFuture(args={}) {
  const candidateId=String(args.candidateId??args.futureId??args.routeId??'').trim();
  if (!candidateId) throw new Error('outline select cần --candidate-id.');
  const session=await selectLivingOutlineCandidate({sessionId:args.sessionId??null,candidateId});
  emitProgress('completed',`Đã chọn ${candidateId} để engineering; route vẫn NON_CANON.`,{sessionId:session.sessionId,candidateId});
  return {ok:true,...session};
}

export async function engineerSelectedLivingOutlineFutureWithAi(args={}) {
  const session=await readLivingOutlineSession({sessionId:args.sessionId??null});
  if (!session || session.status!=='ROUTE_SELECTED') throw new Error('Hãy chọn một candidate future trước khi chạy Outline Engineering.');
  const selected=(session.candidates??[]).find((row)=>row.id===session.selectedCandidateId);
  if (!selected) throw new Error('Selected future không còn tồn tại trong Living Outline session.');

  const config=await loadConfig();
  const cfg=taskConfig(config,'outline',args);
  emitProgress('sync','Kiểm tra freshness trước khi engineering route đã chọn.',{model:cfg.model,numCtx:cfg.numCtx,sessionId:session.sessionId});
  const sync=await syncStoryKnowledge({force:false,reason:'before-living-outline-engineering'});
  if (String(sync.knowledgeVersion)!==String(session.knowledgeVersion)) throw new Error('knowledgeVersion đã thay đổi; hãy khám phá lại causal futures từ source mới.');
  const graph=await storyGraphStatus();
  if (String(graph.generatedAt)!==String(session.graphGeneratedAt)) throw new Error('Story graph đã thay đổi; hãy khám phá lại causal futures.');
  const rootInsertion=session.anchorNodeId==='ROOT';
  const anchor=rootInsertion ? null : (graph.nodes??[]).find((node)=>node.id===session.anchorNodeId&&node.kind==='outline');
  if (!rootInsertion && !anchor) throw new Error(`Outline anchor không còn tồn tại: ${session.anchorNodeId}.`);
  if (rootInsertion && (graph.nodes??[]).some((node)=>node.kind==='outline')) throw new Error('Project đã có outline node; hãy mở session mới từ một anchor hiện hành.');
  const currentNext=rootInsertion ? null : (graph.edges??[]).find((edge)=>edge.kind==='sequence_next'&&edge.scope==='outline'&&edge.from===session.anchorNodeId)?.to??null;
  if (currentNext!==(session.anchorNextNodeId??null)) throw new Error('Quan hệ next của outline anchor đã thay đổi; hãy khám phá lại futures.');

  await assertTaskModelReady(cfg);
  const prepared=await prepareStoryTask({
    task:'outline_edit',outlineNodeIds:rootInsertion?[]:[session.anchorNodeId],anchorNodeIds:rootInsertion?[]:[session.anchorNodeId],requireGraphContext:!rootInsertion,
    query:`Engineering selected Living Outline future ${selected.id} ${rootInsertion?'thành root spine đầu tiên':`sau ${session.anchorNodeId}`}. ${session.instruction}`.trim(),
  });
  if (!prepared.ok) throw new Error(`NovelOS chưa dựng được context Outline Engineering: ${(prepared.blocked??[]).join(' | ')}`);
  if (String(prepared.knowledgeVersion)!==String(session.knowledgeVersion)) throw new Error('Context mới không còn cùng knowledgeVersion với candidate session.');
  const context=fitContext(await fsp.readFile(safeResolve(prepared.contextFile),'utf8'),cfg,9000);
  const engineeringPrompt=await storyWorkflowPrompt('15-selected-future-to-outline.md');
  emitProgress('outline-engineering','AI đang engineering route tác giả đã chọn; chưa ghi source.',{model:cfg.model,numCtx:cfg.numCtx,candidateId:selected.id});
  const result=await aiStructured({
    cfg,schema:NEXT_OUTLINE_SCHEMA,temperature:cfg.temperature??0.35,language:'vi',
    messages:[
      {role:'system',content:`${systemContract()}${engineeringPrompt}`},
      {role:'user',content:`LIVING OUTLINE SESSION:\n${JSON.stringify({currentCausalState:session.currentCausalState,liveVectors:session.liveVectors,selectionReason:session.selectionReason,intentionalResidues:session.intentionalResidues},null,2)}\n\nSELECTED FUTURE:\n${JSON.stringify(selected,null,2)}\n\nANCHOR:\n${anchor?JSON.stringify(anchor,null,2):'ROOT SPINE MỚI'}\n\nGRAPH CONTEXT ENVELOPE:\n${JSON.stringify(prepared.graphContextEnvelope,null,2)}\n\nCONTEXT PACKAGE:\n${context}`},
    ],
  });
  emitAiUsages('outline-engineering',result,{anchorNodeId:session.anchorNodeId,candidateId:selected.id});
  const value=result.value??{};
  const allowedCanon=new Set(prepared.graphContextEnvelope?.canonNodeIds??[]);
  const requestedCanonNodeIds=[...new Set((value.canonNodeIds??[]).map(String).filter(Boolean))];
  const invalidCanonNodeIds=requestedCanonNodeIds.filter((id)=>!allowedCanon.has(id));
  if (invalidCanonNodeIds.length) throw new Error(`Outline Engineering trả canon link ngoài graph context: ${invalidCanonNodeIds.join(', ')}.`);
  const canonNodeIds=requestedCanonNodeIds;
  const nodeId=proposedOutlineNodeId(value.suggestedId,graph);
  const contentFields={...value};
  delete contentFields.suggestedId;
  delete contentFields.canonNodeIds;
  const anchorResolution=rootInsertion ? 'spine' : String(anchor.resolution??anchor.type??anchor.subtype??anchor.data?.resolution??anchor.data?.type??'arc').trim()||'arc';
  const node={
    id:nodeId,kind:'outline',subtype:anchorResolution,label:String(value.title??'').normalize('NFC').trim(),status:'DRAFT_REVIEW',
    data:{
      ...contentFields,type:anchorResolution,resolution:anchorResolution,parentId:session.parentNodeId??'',
      readyForChapterization:false,canonNodeIds,reviewState:'AUTHOR_REVIEW_PENDING',
      livingOutlineSessionId:session.sessionId,livingOutlineCandidateId:selected.id,
    },
  };
  const proposal=await saveOutlineProposal({
    proposalId:`outline-proposal-${Date.now()}`,createdAt:nowIso(),knowledgeVersion:prepared.knowledgeVersion,
    graphGeneratedAt:graph.generatedAt,sourceTaskId:prepared.taskId,graphContextEnvelope:prepared.graphContextEnvelope,
    insertionMode:rootInsertion?'root':'after-anchor',anchorNodeId:rootInsertion?null:session.anchorNodeId,anchorNextNodeId:session.anchorNextNodeId,parentNodeId:session.parentNodeId,
    node,canonNodeIds,instruction:session.instruction,sourceLivingOutlineSessionId:session.sessionId,
    sourceLivingOutlineCandidateId:selected.id,
  });
  const updatedSession=await markLivingOutlineEngineered({sessionId:session.sessionId,proposalId:proposal.proposalId});
  emitProgress('completed',`Route ${selected.id} đã thành outline proposal ${nodeId}; cần tác giả duyệt.`,{model:cfg.model,numCtx:cfg.numCtx,nodeId,sessionId:session.sessionId});
  return {ok:true,...proposal,livingOutlineSession:updatedSession,route:{task:'outline',workflow:'outline-engineering',model:cfg.model,numCtx:cfg.numCtx}};
}

export async function generateNextOutlineNodeWithAi(args={}) {
  const config=await loadConfig();
  const cfg=taskConfig(config,'outline',args);
  emitProgress('sync','Đồng bộ source trước khi đề xuất dàn ý kế tiếp.',{model:cfg.model,numCtx:cfg.numCtx,task:'outline'});
  await syncStoryKnowledge({force:false,reason:'before-next-outline-proposal'});
  const [outlineGraph,graph]=await Promise.all([outlineGraphStatus(),storyGraphStatus()]);
  const requestedAnchor=String(args.anchorNodeId??args.outlineNodeId??args.nodeId??'').trim();
  const fallbackAnchor=(outlineGraph.tailIds??[])[0]
    ?? (outlineGraph.nodes??[]).at(-1)?.id
    ?? null;
  const anchorNodeId=requestedAnchor||fallbackAnchor;
  const anchor=(outlineGraph.nodes??[]).find((node)=>node.id===anchorNodeId);
  if (!anchor) throw new Error('Không có node dàn ý active/tail hợp lệ để sinh node kế tiếp.');
  await assertTaskModelReady(cfg);
  const instruction=String(args.instruction??args.query??args.prompt??'').trim();
  const prepared=await prepareStoryTask({
    task:'outline_edit',outlineNodeIds:[anchorNodeId],anchorNodeIds:[anchorNodeId],requireGraphContext:true,
    query:`Đề xuất node dàn ý kế tiếp sau ${anchorNodeId}. ${instruction}`.trim(),
  });
  if (!prepared.ok) throw new Error(`NovelOS chưa dựng được graph context cho dàn ý kế tiếp: ${(prepared.blocked??[]).join(' | ')}`);
  const context=fitContext(await fsp.readFile(safeResolve(prepared.contextFile),'utf8'),cfg,8500);
  emitProgress('outline-next','AI đang đề xuất node dàn ý kế tiếp; chưa ghi vào source graph.',{model:cfg.model,numCtx:cfg.numCtx,anchorNodeId});
  const result=await aiStructured({
    cfg,schema:NEXT_OUTLINE_SCHEMA,temperature:cfg.temperature??0.35,language:'vi',
    messages:[
      {role:'system',content:`${systemContract()}Bạn là kiến trúc sư dàn ý phân cấp. Chỉ đề xuất một node sibling kế tiếp, cùng độ phân giải và cùng parent với node anchor, dựa trên graph context. Ưu tiên canon liên kết từ parent như ràng buộc nhất quán, không coi canon là kịch bản bắt buộc. canonNodeIds chỉ ghi những canon thực sự được dùng và chỉ được lấy từ GRAPH CONTEXT ENVELOPE; mảng rỗng là hợp lệ. Trường story là mặt dàn ý chính: một đoạn tiếng Việt tự nhiên kể người cụ thể muốn và làm gì, lực chủ động nào cản họ, tình thế/hình ảnh đáng nhớ và diễn biến dẫn tới lựa chọn. decisiveChoice, consequence và carryover phải ngắn, cụ thể. Không xuất ma trận state/capability/owner/audit; các kiểm tra ấy chạy hậu trường.`},
      {role:'user',content:`ANCHOR OUTLINE NODE:\n${JSON.stringify(anchor,null,2)}\n\nGRAPH CONTEXT ENVELOPE:\n${JSON.stringify(prepared.graphContextEnvelope,null,2)}\n\nYÊU CẦU TÁC GIẢ:\n${instruction||'Không có.'}\n\nCONTEXT:\n${context}`},
    ],
  });
  emitAiUsages('outline-next',result,{anchorNodeId});
  const value=result.value??{};
  const allowedCanon=new Set(prepared.graphContextEnvelope?.canonNodeIds??[]);
  const requestedCanonNodeIds=[...new Set((value.canonNodeIds??[]).map(String).filter(Boolean))];
  const invalidCanonNodeIds=requestedCanonNodeIds.filter((id)=>!allowedCanon.has(id));
  if (invalidCanonNodeIds.length) throw new Error(`AI trả canon link ngoài graph context: ${invalidCanonNodeIds.join(', ')}.`);
  const canonNodeIds=requestedCanonNodeIds;
  const nodeId=proposedOutlineNodeId(value.suggestedId,graph);
  const contentFields={...value};
  delete contentFields.suggestedId;
  delete contentFields.canonNodeIds;
  const anchorResolution=String(anchor.resolution??anchor.type??anchor.subtype??anchor.data?.resolution??anchor.data?.type??'arc').trim()||'arc';
  const anchorParentId=String(anchor.parentId??anchor.data?.parentId??'').trim()||null;
  const node={
    id:nodeId,kind:'outline',subtype:anchorResolution,label:String(value.title??'').normalize('NFC').trim(),status:'DRAFT_REVIEW',
    data:{
      ...contentFields,type:anchorResolution,resolution:anchorResolution,parentId:anchorParentId??'',
      readyForChapterization:false,canonNodeIds,
      reviewState:'AUTHOR_REVIEW_PENDING',
    },
  };
  const currentNext=(graph.edges??[]).find((edge)=>edge.kind==='sequence_next'&&edge.scope==='outline'&&edge.from===anchorNodeId)?.to??null;
  const proposal=await saveOutlineProposal({
    proposalId:`outline-proposal-${Date.now()}`,createdAt:nowIso(),knowledgeVersion:prepared.knowledgeVersion,
    graphGeneratedAt:graph.generatedAt,sourceTaskId:prepared.taskId,graphContextEnvelope:prepared.graphContextEnvelope,
    anchorNodeId,anchorNextNodeId:currentNext,parentNodeId:anchorParentId,node,canonNodeIds,instruction,
  });
  emitProgress('completed',`Đã tạo đề xuất ${nodeId}; cần duyệt trước khi ghi source graph.`,{model:cfg.model,numCtx:cfg.numCtx,anchorNodeId,nodeId});
  return {ok:true,...proposal,route:{task:'outline',model:cfg.model,numCtx:cfg.numCtx}};
}

export async function approveNextOutlineNode() {
  const proposal=await readOutlineProposal();
  const approved=await approveOutlineProposal();
  let livingOutlineSession=null;
  if (proposal?.sourceLivingOutlineSessionId) {
    livingOutlineSession=await markLivingOutlineApproved({sessionId:proposal.sourceLivingOutlineSessionId});
  }
  return livingOutlineSession ? {...approved,livingOutlineSession} : approved;
}

export async function writeChapterWithOllama(args={}) {
  const config=await loadConfig();
  const sceneWorkflowPrompt=await storyWorkflowPrompt('50-chapter-to-scene-beat.md');
  const proseWorkflowPrompt=await storyWorkflowPrompt('60-scene-beat-to-prose.md');
  const sceneCfg=taskConfig(config,'scenePlan',args);
  const writerCfg=taskConfig(config,'writer',args);
  const criticCfg=taskConfig(config,'critic',args);
  const reviseCfg=taskConfig(config,'revise',args);
  await assertTaskModelReady(sceneCfg); await assertTaskModelReady(writerCfg);
  await assertTaskModelReady(criticCfg); await assertTaskModelReady(reviseCfg);

  emitProgress('sync','Đồng bộ source trước lượt viết.',{model:sceneCfg.model,numCtx:sceneCfg.numCtx,task:'writeSegment'});
  const sync=await syncStoryKnowledge({force:false,reason:'before-ollama-write-segment'});
  const storyStatus=await storyTaskStatus();
  const requested=Number(String(args.chapter ?? args.chapterId ?? '').match(/\d+/)?.[0] ?? 0);
  const chapter=requested || Number(storyStatus.lastCompletedChapter ?? 0)+1;
  const [{storyMap},outlineGraph]=await Promise.all([
    buildStoryIndex({force:false}),
    outlineGraphStatus(),
  ]);
  const instruction=String(args.instruction ?? args.query ?? args.prompt ?? '').trim();
  const card=await currentChapterCard(chapter,storyMap);
  if(!card) {
    throw new Error(`AI_WORKFLOW_BLOCKED: Chương ${chapter} requires a current chapter card before AI scene/prose work.`);
  }
  const outlineNodeIds=requireApprovedOutlineNodes({
    operation:`write Chương ${chapter}`,
    outlineGraph,
    outlineNodeIds:card.outlineNodeIds,
  });
  const persistentScenePlan=await readChapterScenePlan(chapter);
  let sceneEnvelope=sceneCursorEnvelope(persistentScenePlan);
  if(persistentScenePlan && !sceneEnvelope?.scene) {
    emitProgress('warning',`Scene/Beat plan Chương ${chapter} đã hoàn tất; tiếp tục prose ngoài plan theo author override.`,{chapter});
    sceneEnvelope=null;
  } else if(persistentScenePlan && sceneEnvelope?.scene && !sceneEnvelope?.currentBeat) {
    emitProgress('warning',`Scene ${sceneEnvelope.scene.id} không còn beat chưa hoàn tất; tiếp tục prose ngoài beat plan.`,{chapter});
    sceneEnvelope=null;
  }
  emitProgress('context','Dựng context viết và đọc file trước của cùng chương.',{model:sceneCfg.model,numCtx:sceneCfg.numCtx,chapter});
  const prepared=await prepareStoryTask({
    task:'write_chapter',chapter:chapterId(chapter),
    outlineNodeIds,anchorNodeIds:outlineNodeIds,requireGraphContext:true,
    query:instruction || `Viết file prose tiếp theo của Chương ${chapter} “${card.title}”, bám canon hiện hành và chapter card/outline đã duyệt.`,
  });
  if(!prepared.ok) throw new Error(`NovelOS chặn viết chương: ${(prepared.blocked??[]).join(' | ')}`);
  const context=fitContext(await fsp.readFile(safeResolve(prepared.contextFile),'utf8'),sceneCfg,8000);
  const writerContext=fitContext(context,writerCfg,9000);
  const criticContext=fitContext(context,criticCfg,5000);
  const reviseContext=fitContext(context,reviseCfg,5000);
  const prior=await priorSegmentContext(config,chapter);
  const policy=await proseFilePolicy();
  const segment=prior.nextSegment;
  const taskDir=path.join(RUNTIME,'runtime','tasks',prepared.taskId);
  const runId=`ollama-${chapterId(chapter)}-${segmentIndex(segment)}-${Date.now()}`;
  const startedAt=nowIso();
  await writeRunArtifact(runId,'context-ref.json',{schemaVersion:'2.1',runId,taskId:prepared.taskId,chapter,segment,knowledgeVersion:prepared.knowledgeVersion,contextFile:prepared.contextFile,sourceHashes:prepared.sourceHashes,graphContextEnvelope:prepared.graphContextEnvelope,startedAt,routes:{scenePlan:{model:sceneCfg.model,numCtx:sceneCfg.numCtx},writer:{model:writerCfg.model,numCtx:writerCfg.numCtx},critic:{model:criticCfg.model,numCtx:criticCfg.numCtx},revise:{model:reviseCfg.model,numCtx:reviseCfg.numCtx}},policy,priorFiles:prior.files,sceneCursor:sceneEnvelope?.cursor??null});

  emitProgress('scene-plan',`Lập kế hoạch chunk prose ${segmentIndex(segment)} theo scene/beat cursor của Chương ${chapter}.`,{model:sceneCfg.model,numCtx:sceneCfg.numCtx,chapter,segment});
  const planner=await aiStructured({cfg:sceneCfg,schema:SCENE_PLAN_SCHEMA,temperature:sceneCfg.temperature,messages:[
    {role:'system',content:`${systemContract()}${sceneWorkflowPrompt}\n\nBạn là Segment Planner. Bạn lập kế hoạch cho MỘT CHUNK prose nằm bên trong Scene hiện tại; prose file/chunk KHÔNG phải Scene. Nếu có SCENE/BEAT NARRATIVE CURSOR thì đó là cấu trúc có thẩm quyền: không tự tạo scene mới, không bỏ qua beat chưa hoàn tất, không nhảy sang scene sau. Chunk sau phải nối đúng chunk trước.`},
    {role:'user',content:`CHAPTER CARD:\n${JSON.stringify(card,null,2)}\n\nSCENE / BEAT NARRATIVE CURSOR:\n${JSON.stringify(sceneEnvelope,null,2)}\n\nFILE INDEX: ${segmentIndex(segment)}\n\nĐUÔI FILE TRƯỚC:\n${prior.tail||'Không có; đây là file đầu.'}\n\nCONTEXT:\n${context}\n\nYêu cầu tác giả: ${instruction||'Không có.'}`}
  ]});
  emitAiUsages('scene-plan', planner, {chapter,segment});
  await writeRunArtifact(runId,'scene-plan.json',planner.value); await writeJson(path.join(taskDir,`scene-plan-${segmentIndex(segment)}.json`),planner.value);

  emitProgress('writer',`EVA đang viết file ${segmentIndex(segment)} (${policy.minWords}–${policy.maxWords} từ).`,{model:writerCfg.model,numCtx:writerCfg.numCtx,chapter,segment});
  const writer=await aiVietnameseChat({cfg:writerCfg,temperature:writerCfg.temperature,messages:[
    {role:'system',content:`${systemContract()}${proseWorkflowPrompt}`},
    {role:'user',content:`${writerContext}\n\n--- NHIỆM VỤ VIẾT FILE ---\n${writerInstruction({chapter,title:card.title,instruction,plan:planner.value,sceneEnvelope,policy,segment,previousTail:prior.tail})}`}
  ]});
  emitAiUsages('writer', writer, {chapter,segment});
  let draft=sanitizeMarkdown(writer.content,chapter,card.title); await writeRunArtifact(runId,'draft-initial.md',draft);

  const diagnoseDraft=async (draftValue,{cycle,final=false}={})=>{
    emitProgress('critic',final
      ? 'Kiểm tra chất lượng bản thảo.'
      : `Critic vòng ${cycle}: kiểm tra continuity, mục đích cảnh, văn phong và độ dài file.`,
    {model:criticCfg.model,numCtx:criticCfg.numCtx,chapter,segment,cycle,final});
    const judged=await aiStructured({cfg:criticCfg,schema:CRITIC_SCHEMA,temperature:criticCfg.temperature,messages:[
      {role:'system',content:`${systemContract()}${proseWorkflowPrompt}\n\nBạn là Critic ở mode DIAGNOSE. Chỉ đánh giá file hiện tại; không đòi file này phải kết thúc toàn chương và không viết lại prose.\nChẩn đoán nhân quả, canon, POV, tu vi, diễn biến; không hydrate Vietnamese specialist trước final.`},
      {role:'user',content:`Mục tiêu file ${policy.minWords}–${policy.maxWords} từ. Kiểm continuity với đuôi file trước, chapter card và phong cách trong graph context.\n\nGRAPH/PHONG CÁCH CONTEXT:\n${criticContext}\n\nCARD:\n${JSON.stringify(card,null,2)}\n\nSCENE / BEAT CURSOR:\n${JSON.stringify(sceneEnvelope,null,2)}\n\nĐUÔI TRƯỚC:\n${prior.tail||'Không có.'}\n\nDRAFT:\n${draftValue}`}
    ]});
    emitAiUsages(final?'critic-final':'critic',judged,{chapter,segment,cycle,final});
    await writeRunArtifact(runId,final?'critic-final.json':`critic-cycle-${cycle}.json`,judged.value);
    return judged.value;
  };

  const maxPasses=maxAiCriticReviserPasses(config.ai?.providers?.ollama?.maxRevisionPasses);
  const proseReviewCycles=[];
  const proseVersions=[draft];
  let revisions=0;
  let words=countWords(draft);
  // Every candidate is diagnosed; a clean candidate is not rewritten for quota.
  let critic=await diagnoseDraft(draft,{cycle:0,final:true});
  while(revisions<maxPasses && needsAiProseRevision(critic)){
    const cycle=revisions+1;
    emitProgress('revise',`Reviser vòng ${cycle}: sửa lỗi Critic đã chỉ ra (${words} từ).`,{model:reviseCfg.model,numCtx:reviseCfg.numCtx,chapter,segment,cycle});
    const revise=await aiVietnameseChat({cfg:reviseCfg,temperature:reviseCfg.temperature,messages:[
      {role:'system',content:`${systemContract()}${proseWorkflowPrompt}\n\nBạn là Reviser ở mode REWRITE. Trả toàn bộ file đã sửa, không giải thích; không ép kết chương. ${PROSE_ONLY_REVISION_CONTRACT}\nChỉ sửa logic/tình tiết thực sự được Critic xác định; Vietnamese micro-skills do last final pass đảm nhiệm.`},
      {role:'user',content:`GRAPH/PHONG CÁCH CONTEXT:\n${reviseContext}\n\nCARD:\n${JSON.stringify(card,null,2)}\n\nĐUÔI FILE TRƯỚC:\n${prior.tail||'Không có.'}\n\nDRAFT (${words} từ):\n${draft}\n\nCRITIC:\n${JSON.stringify(critic,null,2)}\n\nĐây là lần sửa ${cycle}/${maxPasses}; chỉ xử lý findings có căn cứ, không tự bịa lỗi hay thay đổi phong cách không cần thiết. Đưa FILE về ${policy.minWords}–${policy.maxWords} từ.`}
    ]});
    emitAiUsages('revise',revise,{chapter,segment,cycle});
    const revisedDraft=sanitizeMarkdown(revise.content,chapter,card.title);
    if(revisedDraft===draft) throw new Error(`AI_WORKFLOW_BLOCKED: Reviser cycle ${cycle} did not produce an actual rewrite.`);
    proseReviewCycles.push(proseReviewCycleEvidence({cycle,critic}));
    draft=revisedDraft;
    proseVersions.push(draft);
    revisions=cycle;
    words=countWords(draft);
    await writeRunArtifact(runId,`draft-revision-${revisions}.md`,draft);
    critic=await diagnoseDraft(draft,{cycle,final:true});
  }
  await writeRunArtifact(runId,'critic.json',critic);

  const withinWordPolicy=countWords(draft)>=policy.minWords && countWords(draft)<=policy.maxWords;
  const criticalIssuesRemaining=critic.pass?[]:(critic.issues??[]).map(String).filter(Boolean);
  const publicationReady=withinWordPolicy && critic.pass && criticalIssuesRemaining.length===0;
  const dimensionStatus=publicationReady?'pass':'fail';
  await writeJson(path.join(taskDir,'writing-eval.json'),createOllamaWritingEvaluation({
    taskId:prepared.taskId,
    dimensionStatus,
    criticModel:criticCfg.model,
    segment:segmentIndex(segment),
    sourceHash:prepared.sourceHash,
    knowledgeVersion:prepared.knowledgeVersion,
    critic,
  }));

  const criticReport=['# Critic Report','',`- Mode: DIAGNOSE`,`- Scope: final post-revision draft`,`- Pass: ${critic.pass?'yes':'no'}`,`- Severity: ${critic.severity??'none'}`,`- Critic → Reviser cycles: ${revisions}`,`- File: ${segmentIndex(segment)}`,`- Words after workflow: ${countWords(draft)}`,`- Policy: ${policy.minWords}-${policy.maxWords} (${policy.source})`,'','## Diagnosed issues',...(critic.issues?.length?critic.issues.map((x)=>`- ${x}`):['- Không có lỗi được phát hiện.']),'','## Revision instructions',...(critic.revisionInstructions?.length?critic.revisionInstructions.map((x)=>`- ${x}`):['- Không có.']),''].join('\n');
  await atomicWrite(path.join(taskDir,`critic-report-${segmentIndex(segment)}.md`),criticReport);
  await writeJson(path.join(taskDir,'critic-report.json'),createFictionCriticReport({
    legacy:critic,
    chapter,
    segment:segmentIndex(segment),
    freshness:{sourceHash:prepared.sourceHash,knowledgeVersion:prepared.knowledgeVersion},
  }));

  // The *last* content-mutating skill, before any persisted RAW/Delta.
  // Critic and Writing Eval above consume the pre-polish draft only.
  // Re-read the CURRENT story knowledge at this boundary; comparing the
  // prepared version with itself would falsely claim source freshness.
  const knowledgeBeforeFinal=(await buildStoryIndex({force:true})).knowledge.version;
  if (knowledgeBeforeFinal!==prepared.knowledgeVersion) {
    throw new Error(`VIETNAMESE_FINAL_SOURCE_STALE: ${prepared.knowledgeVersion} -> ${knowledgeBeforeFinal}; refresh story context before writing RAW.`);
  }
  const language=String(args.outputLanguage??'vi');
  let vietnameseFinal;
  if (/^(vi|vietnamese)(?:$|[-_])/iu.test(language)) {
    const finalSkill=await fsp.readFile(path.join(APP_ROOT,'skills','vietnamese-native-prose','SKILL.md'),'utf8');
    emitProgress('vietnamese-final','Vietnamese Final: chọn sửa từ/ngữ/nhịp/xưng hô, không đổi nghĩa truyện.',{chapter,segment});
    const polished=await aiVietnameseChat({cfg:reviseCfg,temperature:Math.min(reviseCfg.temperature??0.2,0.3),messages:[
      {role:'system',content:`You are the last content-mutating Vietnamese fiction skill in POLISH mode. After you, only runtime integrity and worldDelta/Settle are allowed. Make only needed punctuation/word/cadence/address fixes; preserve character names, facts, POV, relationships, chronology, power and outcome. Return full unchanged input if no material issue. No commentary.\n\nSKILL INSTRUCTIONS:\n${finalSkill.slice(0,10000)}`},
      {role:'user',content:`PROJECT VOICE & SOURCE INVARIANTS:\n${reviseContext}\n\nCHAPTER CARD:\n${JSON.stringify(card)}\n\nPROSE TO POLISH:\n${draft}`},
    ]});
    emitAiUsages('vietnamese-final',polished,{chapter,segment});
    const proposed=sanitizeMarkdown(polished.content,chapter,card.title);
    vietnameseFinal=finalizeProseWithRollback({
      before:draft,proposed,language,
      sourceVersion:prepared.knowledgeVersion,
      expectedSourceVersion:knowledgeBeforeFinal,
    });
  } else {
    vietnameseFinal=finalizeProseWithRollback({before:draft,language});
  }
  draft=vietnameseFinal.prose;
  proseVersions[proseVersions.length-1]=draft;
  const publicationReadyAfterFinal=publicationReady &&
    countWords(draft)>=policy.minWords && countWords(draft)<=policy.maxWords &&
    !vietnameseFinal.rolledBack;
  await writeRunArtifact(runId,'vietnamese-final.json',vietnameseFinal.evidence);
  await writeRunArtifact(runId,'prose-after-vietnamese-final.md',draft);

  emitProgress('save','Lưu Raw bất biến và cập nhật đúng một Draft làm việc của chương.',{model:writerCfg.model,numCtx:writerCfg.numCtx,chapter,segment});
  const slug=slugVietnamese(card.title); const base=`${indexChapter(chapter)}_Chuong-${chapter}-${slug}--${segmentIndex(segment)}.md`;
  const rawRoot=String(config.writingRuntime?.rawChapterRoot ?? 'manuscript/raw').replace(/[\/]+$/,''); const relative=`${rawRoot}/${base}`; const target=safeResolve(relative);
  if(fs.existsSync(target) && !args.replace) throw new Error(`File Raw đã tồn tại: ${relative}`);
  await atomicWrite(target,draft);
  const working=await appendRawToWorkingDraft(config,chapter,card.title,draft,{rebuild:Boolean(args.replace)});
  const draftRelative=working.draftRelative;
  const afterSync=await syncStoryKnowledge({force:true,reason:'ollama-raw-segment-written'});
  let chapterStateTimeline=null; let chapterStateTimelineWarning=null;
  try{
    emitProgress('timeline-sync',`Cập nhật hình chiếu nhân vật cho Chương ${chapter} sau khi lưu bản thảo.`,{chapter,segment});
    chapterStateTimeline=await syncChapterStateTimeline(args);
  }catch(error){
    chapterStateTimelineWarning=error instanceof Error?error.message:'Không thể cập nhật timeline trạng thái nhân vật.';
    emitProgress('warning',`Bản thảo đã lưu nhưng timeline trạng thái chưa cập nhật: ${chapterStateTimelineWarning}`,{chapter,segment});
  }
  const qualityOwnership={
    critic:{...WRITE_CHAPTER_QUALITY_OWNERSHIP.critic,executed:true},
    reviser:{...WRITE_CHAPTER_QUALITY_OWNERSHIP.reviser,executed:revisions>0},
    independentVietnameseStage:WRITE_CHAPTER_QUALITY_OWNERSHIP.independentVietnameseStage,
    vietnameseFinal:{...WRITE_CHAPTER_QUALITY_OWNERSHIP.vietnameseFinal,
      executed:vietnameseFinal.evidence.stage==='VIETNAMESE_FINAL',
      applied:vietnameseFinal.evidence.no_material_change===false &&
        !vietnameseFinal.rolledBack,
      inputHash:vietnameseFinal.evidence.inputHash,
      outputHash:vietnameseFinal.evidence.outputHash},
  };
  const proseReview={cycles:proseReviewCycles,proseVersions,
    finalCritic:{mode:'DIAGNOSE',pass:critic.pass===true,severity:critic.severity??'none',
      issues:Array.isArray(critic.issues)?critic.issues.map(String):[]},
    criticalIssuesRemaining,publicationReady:publicationReadyAfterFinal,
    vietnameseFinal:vietnameseFinal.evidence};
  const result={schemaVersion:'2.4',runId,engine:'ollama',provider:'ollama',chapter,title:card.title,segment,segmentLabel:segmentIndex(segment),taskId:prepared.taskId,graphContextEnvelope:prepared.graphContextEnvelope,sceneCursor:sceneEnvelope?.cursor??null,outputFile:relative,draftFile:draftRelative,wordCount:countWords(draft),filePolicy:policy,revisions,proseReview,qualityOwnership,vietnameseFinal:vietnameseFinal.evidence,chapterStateTimeline,chapterStateTimelineWarning,routes:{scenePlan:{model:sceneCfg.model,numCtx:sceneCfg.numCtx},writer:{model:writerCfg.model,numCtx:writerCfg.numCtx},critic:{model:criticCfg.model,numCtx:criticCfg.numCtx},revise:{model:reviseCfg.model,numCtx:reviseCfg.numCtx}},knowledgeBefore:sync.knowledgeVersion,knowledgeUsed:prepared.knowledgeVersion,knowledgeAfter:afterSync.knowledgeVersion,startedAt,completedAt:nowIso(),reviewStatus:'pending-author-review',settled:false};
  await writeRunArtifact(runId,'result.json',result);
  emitProgress('completed',`Đã xong file ${segmentIndex(segment)}; chương vẫn có thể viết tiếp file kế.`,{model:writerCfg.model,numCtx:writerCfg.numCtx,chapter,segment,outputFile:relative});
  return result;
}

export async function listOllamaRuns({limit=50}={}) {
  if(!fs.existsSync(OLLAMA_RUNS)) return [];
  const dirs=(await fsp.readdir(OLLAMA_RUNS,{withFileTypes:true})).filter((x)=>x.isDirectory()).map((x)=>x.name).sort().reverse().slice(0,limit);
  const rows=[]; for(const dir of dirs){const file=path.join(OLLAMA_RUNS,dir,'result.json'); if(!fs.existsSync(file)) continue; try{rows.push(await readJson(file));}catch{}}
  return rows;
}

async function latestRunForChapter(chapter){const runs=await listOllamaRuns({limit:300});return runs.find((r)=>Number(r.chapter)===Number(chapter))??null;}

export async function approveChapterWithOllama(args={}) {
  const config=await loadConfig();
  const cfg=taskConfig(config,'continuity',args);
  await assertTaskModelReady(cfg);
  const storyStatus=await storyTaskStatus();
  const requested=Number(String(args.chapter ?? args.chapterId ?? '').match(/\d+/)?.[0] ?? 0);
  const chapter=requested||Number(storyStatus.lastCompletedChapter??0)+1;
  const plan=await approvedChapterCard(chapter);
  const draftRoot=String(config.writingRuntime?.draftChapterRoot ?? 'manuscript/drafts');
  const rawRoot=String(config.writingRuntime?.rawChapterRoot ?? 'manuscript/raw');

  emitProgress('collect','Thu Draft làm việc duy nhất của chương; tự hợp nhất Draft legacy nếu cần.',{model:cfg.model,numCtx:cfg.numCtx,chapter});
  let drafts=await chapterFiles(draftRoot,chapter);
  const raws=await chapterFiles(rawRoot,chapter);
  if(drafts.length>1) {
    const consolidated=await consolidateLegacyDrafts(config,chapter,plan?.title ?? `Chương ${chapter}`);
    drafts=consolidated?[consolidated]:[];
  }
  if(!drafts.length && raws.length) {
    const rebuilt=await rebuildDraftFromRaw(config,chapter,plan?.title ?? `Chương ${chapter}`);
    drafts=await chapterFiles(draftRoot,chapter);
    if(!drafts.length) throw new Error(`Không dựng được Draft Chương ${chapter} từ Raw.`);
    emitProgress('collect',`Đã dựng một Draft từ ${rebuilt.raws.length} Raw segment.`,{model:cfg.model,numCtx:cfg.numCtx,chapter});
  }
  if(!drafts.length) throw new Error(`Chưa có Draft hoặc Raw cho Chương ${chapter}.`);
  const source=drafts[drafts.length-1];
  const prose=(await fsp.readFile(source.file,'utf8')).normalize('NFC');

  emitProgress('continuity','Tóm tắt continuity từ Draft tác giả đang chỉnh.',{model:cfg.model,numCtx:cfg.numCtx,chapter,fileCount:1,fileIndex:1});
  const summaryResult=await aiStructured({cfg,schema:CHAPTER_SUMMARY_SCHEMA,temperature:cfg.temperature,messages:[
    {role:'system',content:`${systemContract()}Bạn là Settlement Summarizer. Chỉ tóm tắt prose tác giả đã duyệt; không thêm fact mới.`},
    {role:'user',content:`Tóm tắt Chương ${chapter} trong 3-8 câu để continuity dùng cho chương sau. Giữ thay đổi trạng thái, quyết định, quan hệ, hook và điểm kết.\n\nPLAN:\n${plan?JSON.stringify(plan,null,2):'Không có.'}\n\nDRAFT TÁC GIẢ:\n${prose}`}
  ]});
  emitAiUsages('continuity', summaryResult, {chapter,fileIndex:1,fileCount:1});
  const summary=String(summaryResult.value.summary??'').trim();
  if(!summary) throw new Error('Không tạo được tóm tắt continuity khi chốt chương.');

  const readyRoot=String(config.writingRuntime?.readyChapterRoot ?? 'manuscript/ready').replace(/[\\/]+$/,'');
  const readyDir=safeResolve(readyRoot);
  await ensureDir(readyDir);
  const readyRows=await chapterFiles(readyRoot,chapter);
  const versions=readyRows.map((row)=>Number(row.name.match(/--ready-(\d+)\.md$/i)?.[1] ?? 0));
  const version=Math.max(0,...versions)+1;
  const title=titleFromMarkdown(prose,plan?.title ?? `Chương ${chapter}`);
  const readyName=`${indexChapter(chapter)}_Chuong-${chapter}-${slugVietnamese(title)}--ready-${String(version).padStart(3,'0')}.md`;
  const readyRelative=`${readyRoot}/${readyName}`;
  emitProgress('copy',`Tạo Ready for read v${String(version).padStart(3,'0')} từ một Draft duy nhất.`,{model:cfg.model,numCtx:cfg.numCtx,chapter});
  await atomicWrite(safeResolve(readyRelative),prose);

  const completedBefore=Number(storyStatus.lastCompletedChapter??0);
  let settled=null;
  let taskId=null;
  if(chapter===completedBefore+1){
    const run=await latestRunForChapter(chapter);
    taskId=run?.taskId??null;
    if(!taskId){
      const prepared=await prepareStoryTask({task:'write_chapter',chapter:chapterId(chapter),query:`Chốt Ready for read Chương ${chapter}; không viết lại prose.`});
      if(!prepared.ok){await fsp.rm(safeResolve(readyRelative),{force:true}); throw new Error(`NovelOS chưa thể chốt Chương ${chapter}: ${(prepared.blocked??[]).join(' | ')}`);}
      taskId=prepared.taskId;
    }
    const taskDir=path.join(RUNTIME,'runtime','tasks',String(taskId));
    const deltaFile=path.join(taskDir,'delta.json');
    await writeJson(deltaFile,{schemaVersion:'3.0',taskId,taskType:'write_chapter',summary,changedFiles:[source.relative,readyRelative],affectedEntities:[],affectedChapterRanges:[{from:chapter,to:chapter}],decisions:[],writingFeedback:[],narrative:{chapter,summary,currentStatePatch:{},facts:[],hookOps:[]}});
    emitProgress('settle','Cập nhật narrative state sau khi Ready được tạo.',{model:cfg.model,numCtx:cfg.numCtx,chapter});
    try{settled=await settleStoryTask({taskId,delta:rel(deltaFile)});}catch(error){await fsp.rm(safeResolve(readyRelative),{force:true}); throw error;}
    if(run?.runId){
      const resultFile=path.join(OLLAMA_RUNS,String(run.runId),'result.json');
      if(fs.existsSync(path.dirname(resultFile))) await writeJson(resultFile,{...run,reviewStatus:'ready',settled:true,readyFile:readyRelative,readyAt:nowIso(),summary});
    }
  } else if(chapter>completedBefore+1) {
    await fsp.rm(safeResolve(readyRelative),{force:true});
    throw new Error(`Không thể chốt Chương ${chapter}; continuity hiện mới tới Chương ${completedBefore}.`);
  }

  emitProgress('sync','Đồng bộ tri thức sau khi tạo Ready for read.',{model:cfg.model,numCtx:cfg.numCtx,chapter});
  const after=await syncStoryKnowledge({force:true,reason:'author-ready-chapter'});
  let chapterStateTimeline=null; let chapterStateTimelineWarning=null;
  try{
    emitProgress('timeline-sync',`Cập nhật mốc Chương ${chapter} sau khi chốt Ready for read.`,{chapter});
    chapterStateTimeline=await syncChapterStateTimeline(args);
  }catch(error){
    chapterStateTimelineWarning=error instanceof Error?error.message:'Không thể đồng bộ timeline trạng thái sau khi chốt chương.';
    emitProgress('warning',`Ready for read đã được tạo nhưng timeline trạng thái chưa cập nhật: ${chapterStateTimelineWarning}`,{chapter});
  }
  emitProgress('completed','Đã tạo Ready for read; chưa tự public. Chọn bản Ready active trong NovelOS để đẩy sang web.',{model:cfg.model,numCtx:cfg.numCtx,chapter,readyFile:readyRelative});
  return {ok:true,chapter,sourceFile:source.relative,draftFile:source.relative,readyFile:readyRelative,readyVersion:version,summary,settled,chapterStateTimeline,chapterStateTimelineWarning,knowledgeAfter:after.knowledgeVersion,route:{task:'continuity',model:cfg.model,numCtx:cfg.numCtx}};
}
