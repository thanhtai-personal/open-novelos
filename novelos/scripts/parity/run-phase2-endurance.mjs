#!/usr/bin/env node
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE=path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT=path.resolve(HERE,'../..');
const SELF=fileURLToPath(import.meta.url);

function check(condition,message,details=null) {
  if (!condition) {
    const error=new Error(message);
    error.details=details;
    throw error;
  }
}
function codeWord(n) {
  let value=n, out='';
  while(value>0){ value-=1; out=String.fromCharCode(97+(value%26))+out; value=Math.floor(value/26); }
  return `moc${out}`;
}
async function write(file,text) {
  await fsp.mkdir(path.dirname(file),{recursive:true});
  await fsp.writeFile(file,text,'utf8');
}
async function writeJson(file,value) {
  await write(file,`${JSON.stringify(value,null,2)}\n`);
}

async function createFixture(root) {
  const cfg={
    schemaVersion:'3.0',
    projectName:'NovelOS Phase2 Endurance Fixture',
    defaultLanguage:'vi',
    chapterIdPattern:'^chapter-\\d{4,}$',
    chapterPadding:4,
    authorityRoots:['canon','characters','writing-profile','README.md','AGENTS.md','skills/SKILL.md'],
    chapterRoots:['manuscript/raw','manuscript/drafts','manuscript/ready'],
    runtimeRoot:'.novelos',
    limits:{maxFileBytes:2097152,maxSearchResults:100,maxSnippetLength:500},
    storyRuntime:{
      sectionMaxChars:4000,sectionOverlapChars:300,
      excludedSourceRoots:['canon/05-dan-y/versions/v1'],
      taskProfiles:{
        write_chapter:{budgetChars:18000,topSections:8,recentProse:2,writingReserveRatio:0,writingTopSections:0},
        prose_revise:{budgetChars:18000,topSections:8,recentProse:2,writingReserveRatio:0,writingTopSections:0},
        audit_conflict:{budgetChars:18000,topSections:8,recentProse:0,writingReserveRatio:0,writingTopSections:0},
        research_lookup:{budgetChars:12000,topSections:6,recentProse:0}
      }
    },
    writingRuntime:{
      requireScenePlan:false,requireWritingEval:false,blockOnCriticalFail:true,
      criticalDimensions:['continuity','scenePurpose','characterAgency','genreFit'],
      preferenceMemoryRoot:'.novelos/state/writing',
      rawChapterRoot:'manuscript/raw',draftChapterRoot:'manuscript/drafts',readyChapterRoot:'manuscript/ready',
      goldCorpusRoots:[],contrastCorpusRoots:[]
    },
    projectId:'phase2-endurance',
    ai:{defaultProvider:'ollama',providers:{ollama:{baseUrl:'http://127.0.0.1:11434',model:'fixture',temperature:0.1,numCtx:8192,timeoutMs:1000}},routing:{}}
  };
  await writeJson(path.join(root,'.novelos/config/novel-os.json'),cfg);
  await write(path.join(root,'README.md'),'# Phase2 Endurance Fixture\n\nSource-first fixture for NovelOS endurance testing.\n');
  await write(path.join(root,'AGENTS.md'),'# Agent\n\nKhông bịa canon. Source CURRENT thắng projection.\n');
  await write(path.join(root,'skills/SKILL.md'),'# Writing skill\n\nGiữ continuity, agency và nhân quả.\n');
  await write(path.join(root,'characters/001_Tam_Son.md'),'# Tam Sơn\n\nTam Sơn là POV chính trong fixture. Mỗi chương phải tạo một lựa chọn có hậu quả.\n');
  await write(path.join(root,'writing-profile/style.md'),'# Style\n\nCâu văn biến thiên, tránh lặp nguyên câu giữa các chương.\n');
  await write(path.join(root,'canon/05-dan-y/outline.md'),'# Outline CURRENT\n\n60 chương mô phỏng một tuyến tiến triển liên tục để torture-test state, rewrite và resync.\n');
  await write(path.join(root,'canon/05-dan-y/BUG_BASE.md'),'# BUG BASE\n\n## BUG-001 — Continuity\n\nStatus: `GUARD`\n\nKhông nhảy state qua chương chưa settle.\n\n## BUG-002 — Rewrite\n\nStatus: `GUARD`\n\nContinuity rewrite phải rewind về pre-chapter snapshot.\n');
  const lines=[
    '# Registry 60 chương — CURRENT',
    '',
    '| Chương | Tiêu đề | POV / trường cảnh | Tóm tắt / hướng chương | Điểm kết | Ràng buộc |',
    '|---:|---|---|---|---|---|'
  ];
  for(let ch=1;ch<=60;ch+=1){
    const w=codeWord(ch);
    lines.push(`| ${String(ch).padStart(3,'0')} | **${w.toUpperCase()} — Bước ${ch}** | Tam Sơn; trường cảnh ${w} | ${w}a ${w}b ${w}c ${w}d ${w}e mở một mâu thuẫn riêng; Tam Sơn phải đối thoại quanh dấu ${w}f, cân chi phí ${w}g và chọn phương án ${w}h để hậu quả nối sang chương kế. | Quyết định ${w} được thực hiện ngay trước mắt người chứng kiến. | Không time jump; không bỏ offscreen quyết định chính. |`);
  }
  await write(path.join(root,'canon/06-danh-sach-chuong/001_Endurance_CURRENT.md'),`${lines.join('\n')}\n`);
  for(const dir of ['manuscript/raw','manuscript/drafts','manuscript/ready']) await fsp.mkdir(path.join(root,dir),{recursive:true});
}

function proseFor(chapter,revision='original') {
  const w=codeWord(chapter);
  const change=revision==='rewrite' ? 'Lần viết lại buộc hắn thừa nhận lựa chọn cũ che mất một hệ quả quan trọng.' : 'Hắn không vội kết luận, vì người đối diện còn giữ một phần câu chuyện.';
  return `# Chương ${chapter} — ${w.toUpperCase()}\n\nTam Sơn dừng trước dấu mốc ${w}. Gió lùa qua khe cửa, mang theo mùi giấy cũ và tiếng chân người ở hành lang. ${change}\n\n“Chuyện ${w} không thể tính như hôm qua,” người giữ sổ nói, ngón tay vẫn đặt trên mép trang.\n\nTam Sơn kéo chiếc ghế ra nhưng chưa ngồi. “Vậy tính theo thứ gì?”\n\nNgười kia nhìn hắn một lúc rồi chỉ vào dòng cuối. “Theo thứ ngươi sẽ phải trả sau khi bước qua cửa.”\n\nTam Sơn đọc hết dòng chữ ${w}, hỏi lại từng điều khoản và buộc người kia nói rõ phần trách nhiệm đang bị giấu trong cách ghi chép. Cuộc mặc cả ${w} không làm ai vui, nhưng nó khiến lựa chọn của chương ${chapter} có người chịu trách nhiệm cụ thể.\n\nHắn đặt thẻ xuống bàn. Người giữ sổ cầm lấy thẻ ${w} và xoay nó về phía con dấu đang chờ.\n`;
}

async function childMain(root) {
  const storyUrl=pathToFileURL(path.join(APP_ROOT,'engine/lib/story-runtime.mjs')).href;
  const styleUrl=pathToFileURL(path.join(APP_ROOT,'engine/lib/style-intelligence-runtime.mjs')).href;
  const semanticUrl=pathToFileURL(path.join(APP_ROOT,'engine/lib/semantic-audit-runtime.mjs')).href;
  const coreUrl=pathToFileURL(path.join(APP_ROOT,'engine/lib/core.mjs')).href;
  const story=await import(storyUrl);
  const style=await import(styleUrl);
  const semantic=await import(semanticUrl);
  const core=await import(coreUrl);

  await story.syncStoryKnowledge({force:true,reason:'phase2-endurance-initial'});
  const initial=await story.buildStoryIndex({force:false});
  check(initial.storyMap.maxChapter===60,'Fixture phải parse đủ 60 chapter card.',initial.storyMap);

  async function settleChapter(chapter,{revision='original',existingProse=false}={}) {
    const prepared=await story.prepareStoryTask({task:'write_chapter',from:chapter,to:chapter,query:`Viết Chương ${chapter} theo CURRENT card ${codeWord(chapter)}`});
    check(prepared.ok,`Prepare Chương ${chapter} bị block.`,prepared.blocked);
    const taskDir=path.join(core.RUNTIME,'runtime','tasks',prepared.taskId);
    await write(path.join(taskDir,'critic-report.md'),`# Critic\n\nPASS continuity/agency cho Chương ${chapter}.\n`);
    const relProse=`manuscript/drafts/${String(chapter).padStart(5,'0')}_Chuong-${chapter}-${codeWord(chapter)}.md`;
    if(!existingProse) await write(path.join(root,relProse),proseFor(chapter,revision));
    const delta={
      schemaVersion:'3.1',taskId:prepared.taskId,taskType:'write_chapter',
      summary:`Settle Chương ${chapter} trong endurance fixture.`,
      changedFiles:existingProse?[]:[relProse],
      affectedChapterRanges:[{from:chapter,to:chapter}],
      narrative:{
        chapter,
        summary:`${codeWord(chapter)} hoàn tất lựa chọn của Chương ${chapter}.`,
        currentStatePatch:{fixture:{lastMarker:codeWord(chapter),lastDecision:`decision-${chapter}`}},
        facts:[{subject:'Tam Sơn',predicate:'fixture_marker',object:codeWord(chapter)}],
        hookOps:chapter===1?[{op:'open',id:'H-ENDURANCE',text:'Tuyến endurance đang chạy.'}]:chapter===20?[{op:'resolve',id:'H-ENDURANCE'}]:[]
      },
      decisions:[],writingFeedback:[]
    };
    await writeJson(path.join(taskDir,'delta.json'),delta);
    return story.settleStoryTask({taskId:prepared.taskId});
  }

  for(let chapter=1;chapter<=12;chapter+=1) await settleChapter(chapter);

  let history=await story.storyNarrativeHistory({from:1,to:12});
  check(history.rows.filter((x)=>x.valid!==false&&x.beforeFile&&x.afterFile).length===12,'12 chương đầu phải có đủ pre/post narrative snapshot.',history);

  // External canon edit + Resync must stale settled narrative until explicit approved rebase.
  await fsp.appendFile(path.join(root,'canon/05-dan-y/outline.md'),'\n## Canon edit giữa đường\n\nSau Chương 12, quy tắc thử nghiệm được bổ sung từ source ngoài runtime.\n','utf8');
  await story.syncStoryKnowledge({force:true,reason:'phase2-endurance-midstream-canon-edit'});
  let doctor=await story.storyDoctor();
  check(doctor.findings.some((x)=>x.code==='NARRATIVE_STATE_STALE'||x.code==='NARRATIVE_VERSION_MISMATCH'),'Canon edit phải làm projection narrative cần rebase.',doctor.findings);
  await story.rebaseNarrativeState({approved:true,reason:'phase2 endurance explicit author rebase'});
  doctor=await story.storyDoctor();
  check(!doctor.findings.some((x)=>['NARRATIVE_STATE_STALE','NARRATIVE_VERSION_MISMATCH'].includes(x.code)),'Approved rebase phải hội tụ narrative state.',doctor.findings);

  // Rewrite chapter 8 with continuity consequences.
  const rewrite=await story.prepareStoryTask({task:'prose_revise',from:8,to:8,query:'Rewrite Chương 8 và thay đổi continuity từ quyết định tại chương này.'});
  check(rewrite.ok,'Prepare continuity rewrite Chương 8 phải sẵn sàng.',rewrite);
  const rewriteDir=path.join(core.RUNTIME,'runtime','tasks',rewrite.taskId);
  await write(path.join(rewriteDir,'critic-report.md'),'# Critic\n\nPASS continuity rewrite; hậu quả cũ bị thay thế có chủ đích.\n');
  const rel8=`manuscript/drafts/00008_Chuong-8-${codeWord(8)}.md`;
  await write(path.join(root,rel8),proseFor(8,'rewrite'));
  await writeJson(path.join(rewriteDir,'delta.json'),{
    schemaVersion:'3.1',taskId:rewrite.taskId,taskType:'prose_revise',
    summary:'Continuity rewrite Chương 8 trong endurance test.',
    changedFiles:[rel8],
    affectedChapterRanges:[{from:8,to:12}],
    rewrite:{mode:'continuity',chapter:8,reason:'phase2 endurance rewrite'},
    narrative:{
      chapter:8,summary:`${codeWord(8)} được viết lại và đổi hậu quả continuity.`,
      currentStatePatch:{fixture:{lastMarker:codeWord(8),lastDecision:'decision-8-rewritten'}},
      facts:[{subject:'Tam Sơn',predicate:'fixture_marker',object:`${codeWord(8)}-rewritten`}],hookOps:[]
    },
    decisions:[],writingFeedback:[]
  });
  await story.settleStoryTask({taskId:rewrite.taskId});
  const stateAfterRewrite=await core.readJson(path.join(core.RUNTIME,'state/narrative/current-state.json'));
  check(Number(stateAfterRewrite.lastCompletedChapter)===8,'Continuity rewrite phải rewind state về chính chương được viết lại.',stateAfterRewrite);

  history=await story.storyNarrativeHistory({from:8,to:12});
  check(history.rows.filter((x)=>x.chapter>=9&&x.chapter<=12).every((x)=>x.valid===false||!x.afterFile),'History 9-12 phải bị invalidate sau rewrite Chương 8.',history.rows);

  for(let chapter=9;chapter<=12;chapter+=1) await settleChapter(chapter,{existingProse:true});
  for(let chapter=13;chapter<=20;chapter+=1) await settleChapter(chapter);

  doctor=await story.storyDoctor();
  check(doctor.ok,'Doctor phải không có critical sau khi resettle tới Chương 20.',doctor.findings);
  check(!doctor.findings.some((x)=>x.code==='NARRATIVE_HISTORY_GAP'),'Không được thiếu narrative history sau resettle.',doctor.findings);

  history=await story.storyNarrativeHistory({from:1,to:20});
  check(history.rows.filter((x)=>x.valid!==false&&x.beforeFile&&x.afterFile).length===20,'20 chương sau rewrite phải có history hợp lệ đầy đủ.',history.rows);

  const styleReport=await style.styleAudit({source:'drafts',from:1,to:20,save:true});
  check(styleReport.chapterCount===20,'Style audit phải đọc đủ 20 chương prose.',styleReport);
  check(styleReport.counts.critical===0,'Style audit không được có critical.',styleReport.findings);

  const semanticReport=await semantic.semanticChapterAudit({from:1,to:60,ai:false,save:true});
  check(semanticReport.chapterCount===60,'Semantic audit phải đọc đủ 60 card.',semanticReport);
  check(semanticReport.counts.critical===0,'Semantic deterministic audit không được có critical.',semanticReport.findings);

  const search=await story.searchStoryKnowledge('mocah bước 34',{limit:8});
  check(search.results?.length>0,'Retrieval provenance phải trả kết quả trong fixture.',search);
  check(search.results.every((x)=>x.path&&x.heading&&Number(x.startLine)>0),'Mỗi retrieval result phải có provenance file/heading/line.',search.results);

  return {
    ok:true,
    fixtureRoot:root,
    chapterCards:60,
    settledChapters:20,
    rewrittenChapter:8,
    narrativeHistoryValid:history.rows.filter((x)=>x.valid!==false&&x.beforeFile&&x.afterFile).length,
    doctor:{status:doctor.status,critical:doctor.counts.critical,warnings:doctor.counts.warnings},
    style:{chapters:styleReport.chapterCount,critical:styleReport.counts.critical,warnings:styleReport.counts.warnings,info:styleReport.counts.info},
    semantic:{chapters:semanticReport.chapterCount,critical:semanticReport.counts.critical,warnings:semanticReport.counts.warnings,info:semanticReport.counts.info},
    retrievalTop:search.results.slice(0,3).map((x)=>({path:x.path,heading:x.heading,startLine:x.startLine,score:x.score}))
  };
}

async function main() {
  const childIndex=process.argv.indexOf('--child');
  if(childIndex>=0) {
    const root=path.resolve(process.argv[childIndex+1]);
    const result=await childMain(root);
    process.stdout.write(`${JSON.stringify(result,null,2)}\n`);
    return;
  }
  const fixture=await fsp.mkdtemp(path.join(os.tmpdir(),'novelos-phase2-endurance-'));
  await createFixture(fixture);
  const result=spawnSync(process.execPath,[SELF,'--child',fixture],{
    cwd:fixture,
    env:{...process.env,NOVEL_OS_ROOT:fixture,NOVEL_OS_PROJECT_ID:'phase2-endurance',NOVEL_OS_APP_ROOT:APP_ROOT},
    encoding:'utf8',
    maxBuffer:40*1024*1024,
    timeout:240000
  });
  if(result.status!==0) {
    process.stderr.write(result.stdout||'');
    process.stderr.write(result.stderr||'');
    process.exitCode=1;
    return;
  }
  process.stdout.write(result.stdout);
  if(process.env.NOVEL_OS_KEEP_ENDURANCE!=='1') await fsp.rm(fixture,{recursive:true,force:true});
}

main().catch((error)=>{
  console.error(JSON.stringify({ok:false,error:{message:error.message,details:error.details??null,stack:error.stack}},null,2));
  process.exitCode=1;
});
