#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import {
  ROOT, RUNTIME, applyPatch, buildIndex, checkStale, codexStatus, createContext, createJob,
  createSnapshot, deriveState, deterministicAudit, exportJobPrompt, gitCommand, listJobs,
  moveJob, parseArgs, patchDryRun, printJson, recoverJobs, restoreSnapshot, runCodex,
  safeResolve, searchIndex, statusReport, validateFile, writeJson
} from '@novelos/root/engine/lib/core.mjs';
import { bootstrapNarrativeStateFromProse, buildStoryIndex, freshStartNarrativeState, migrateInkosArtifacts, prepareStoryTask, rebaseNarrativeState, searchStoryKnowledge, settleStoryTask, showStoryTask, storyDoctor, storyNarrativeHistory, storyTaskStatus, syncStoryKnowledge } from '@novelos/root/engine/lib/story-runtime.mjs';
import { buildStyleFingerprint, styleAudit } from '@novelos/root/engine/lib/style-intelligence-runtime.mjs';
import { semanticChapterAudit } from '@novelos/root/engine/lib/semantic-audit-runtime.mjs';
import { approveChapterWithOllama, approveNextOutlineNode, approvePreparedChapterPlan, engineerSelectedLivingOutlineFutureWithAi, generateChapterListWithOllama, generateLivingOutlineFuturesWithAi, generateNextOutlineNodeWithAi, listOllamaRuns, ollamaStatus, prepareChapterPlanWithOllama, selectLivingOutlineFuture, writeChapterWithOllama } from '@novelos/root/engine/lib/ollama-runtime.mjs';
import { sourceStructureStatus } from '@novelos/root/engine/lib/source-structure-runtime.mjs';
import { syncOneCharacterWithAi, syncTimelineWithAi } from '@novelos/root/engine/lib/derived-sync-runtime.mjs';
import { addIdea, deleteIdea, editIdea, listIdeas, searchIdeas, showIdea, syncIdeaRegistry } from '@novelos/root/engine/lib/idea-runtime.mjs';
import { developOutlineFromIdeaWithAi } from '@novelos/root/engine/lib/story-workflow-runtime.mjs';
import { livingOutlineStatus } from '@novelos/root/engine/lib/living-outline-runtime.mjs';


async function attachCredentialFromStdin(args) {
  if (!args.credentialStdin) return args;
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk.toString('utf8');
  if (!raw.trim()) return args;
  let payload;
  try { payload = JSON.parse(raw); }
  catch { throw new Error('Credential payload từ stdin không phải JSON hợp lệ.'); }
  return {
    ...args,
    ...(payload?.provider ? { provider: String(payload.provider) } : {}),
    ...(payload?.apiKey ? { apiKey: String(payload.apiKey) } : {}),
  };
}
const HELP = `Codex Story OS CLI

Usage:
  npm run novel -- <command> [options]

Primary Story OS commands:
  task prepare --task auto --query <text> [--from N --to N]
  task settle --task-id <id> [--delta <file>]
  task status
  task show [--task-id <id>]
  chapter prepare --chapter chapter-0001 --query <text>
  chapter-list generate --from 1 --to 10 [--instruction <text>]
  outline next [--anchor-node-id <id>] [--instruction <text>]
  outline explore [--anchor-node-id <id>] [--instruction <target horizon>]
  outline select --candidate-id <id> [--session-id <id>]
  outline engineer [--session-id <id>]
  outline living-status
  outline approve-next
  workflow outline-from-idea [--idea-id IDEA-0001] [--instruction <text>]
  chapter plan [--chapter chapter-0001] [--instruction <text>]
  chapter approve-plan [--chapter chapter-0001]
  chapter write [--chapter chapter-0001] [--instruction <text>] [--model <name>]
  chapter approve [--chapter chapter-0001]
  chapter settle --task-id <id>
  chapter history --chapter N         Xem pre/post narrative snapshot để rewrite an toàn
  chapter rewrite --chapter N --instruction <text>
  state rebase --approved [--reason <text>]
  state bootstrap-prose --approved [--through N] [--reason <text>]  Thay stale structured state bằng continuity neo vào prose CURRENT
  state fresh-start --approved [--reason <text>]             Đưa narrative CURRENT về Chương 0; chỉ chạy khi không còn prose CURRENT
  style fingerprint [--source drafts|ready] [--from N --to N]
  style audit [--source drafts|ready] [--from N --to N]
  semantic-audit [--from N --to N] [--ai]
  sync [--force]                  Đồng bộ source -> knowledge index/manifest
  ollama status|runs              Kiểm tra Ollama / lịch sử lượt viết
  story-index [--force]
  derived character-sync --name <name>
  derived timeline-sync
  health [--force]                Kiểm tra cấu trúc source; dữ liệu lỗi được phân loại/quarantine, không xóa source
  doctor [--fix]                  Kiểm tra hội tụ source/index/state/Ready/task; --fix chạy full resync trước khi kiểm
  story-search --query <text>     Tìm full-text trong Story Index kèm provenance
  idea list [--status CANDIDATE] [--type ARC] [--role PROJECT|SOURCE_PATTERN] [--creative-scope GENERAL|WORLD_INITIAL|MOTIF|SCENE] [--full]
  idea search --query <text> [--role SOURCE_PATTERN] [--limit 8]
  idea show --id IDEA-0001
  idea add --title <text> [--type ARC --status CANDIDATE --creative-scope SCENE --scope <text> --summary <text>]
  idea edit --id IDEA-0001 [--status ADOPTED --title <text> --summary <text>]
  idea delete --id IDEA-0001 [--hard]
  idea sync                       Dựng lại ideas/000_IDEA_REGISTRY.md từ item files

Legacy / Studio-compatible commands:
  help
  status                         Tổng quan project
  index [--force]                Sinh legacy source/entity/reference index
  search --query <text>          Tìm source theo từ khóa
  context --task <type> [--chapter chapter-0001] --query <text>  (write_chapter/prose_revise/skill_update dùng Story Runtime context)
  validate <file> [--type plan|audit|patch|job|context]
  audit                          Audit tất định
  state                          Sinh derived state/timeline/foreshadowing
  report                         Sinh status report
  snapshot --name <name> --files <a,b>
  restore --id <snapshot> [--apply --approved]
  job create|list|next|status|prompt|move|recover|run
  patch dry-run|apply --file <patch> [--approved]
  git status|diff|message
  codex status
`;

export async function runCli(argv = process.argv.slice(2)) {
  const args = await attachCredentialFromStdin(parseArgs(argv)); const [command='help', sub] = args._;
  if (args.help || command === 'help') { process.stdout.write(HELP); return; }
  if (command === 'status') return printJson(await statusReport());
  if (command === 'index') return printJson(await buildIndex({force:Boolean(args.force)}));
  if (command === 'search') return printJson(await searchIndex(args.query??'',{limit:Number(args.limit??20)}));
  if (command === 'context') {
    const task=String(args.task??args.taskType??'').trim();
    if (['write_chapter','prose_revise','skill_update'].includes(task)) return printJson(await prepareStoryTask({...args,task}));
    return printJson(await createContext(args));
  }
  if (command === 'task') {
    if (sub === 'prepare') return printJson(await prepareStoryTask(args));
    if (sub === 'settle') return printJson(await settleStoryTask(args));
    if (sub === 'status') return printJson(await storyTaskStatus());
    if (sub === 'show') return printJson(await showStoryTask(args));
    throw new Error('Subcommand task không hợp lệ.');
  }
  if (command === 'chapter-list') {
    if (sub === 'generate') return printJson(await generateChapterListWithOllama(args));
    throw new Error('Subcommand chapter-list không hợp lệ.');
  }
  if (command === 'outline') {
    if (sub === 'explore') return printJson(await generateLivingOutlineFuturesWithAi(args));
    if (sub === 'select') return printJson(await selectLivingOutlineFuture(args));
    if (sub === 'engineer') return printJson(await engineerSelectedLivingOutlineFutureWithAi(args));
    if (sub === 'living-status') return printJson(await livingOutlineStatus());
    if (sub === 'next') return printJson(await generateNextOutlineNodeWithAi(args));
    if (sub === 'approve-next') return printJson(await approveNextOutlineNode(args));
    throw new Error('Subcommand outline không hợp lệ.');
  }
  if (command === 'workflow') {
    if (sub === 'outline-from-idea') return printJson(await developOutlineFromIdeaWithAi(args));
    throw new Error('Subcommand workflow không hợp lệ.');
  }
  if (command === 'chapter') {
    if (sub === 'prepare') return printJson(await prepareStoryTask({...args,task:'write_chapter'}));
    if (sub === 'plan') return printJson(await prepareChapterPlanWithOllama(args));
    if (sub === 'approve-plan') return printJson(await approvePreparedChapterPlan(args));
    if (sub === 'write') return printJson(await writeChapterWithOllama(args));
    if (sub === 'approve') return printJson(await approveChapterWithOllama(args));
    if (sub === 'settle') return printJson(await settleStoryTask(args));
    if (sub === 'history') return printJson(await storyNarrativeHistory({chapter:Number(args.chapter ?? args._[2] ?? 0),from:Number(args.from ?? 0)||undefined,to:Number(args.to ?? 0)||undefined}));
    if (sub === 'rewrite') {
      const chapter=Number(args.chapter ?? args._[2] ?? 0);
      if (!chapter) throw new Error('chapter rewrite cần --chapter N.');
      return printJson(await prepareStoryTask({...args,task:'prose_revise',from:chapter,to:chapter,chapter,query:args.instruction ?? args.query ?? `Rewrite Chương ${chapter}`}));
    }
    throw new Error('Subcommand chapter không hợp lệ.');
  }
  if (command === 'state' && sub === 'fresh-start') return printJson(await freshStartNarrativeState({approved:Boolean(args.approved),reason:args.reason ?? 'cli-state-fresh-start'}));
  if (command === 'state' && sub === 'rebase') return printJson(await rebaseNarrativeState({approved:Boolean(args.approved),reason:args.reason ?? 'cli-state-rebase'}));
  if (command === 'state' && sub === 'bootstrap-prose') return printJson(await bootstrapNarrativeStateFromProse({
    approved:Boolean(args.approved),
    through:Number(args.through ?? args.chapter ?? 0)||undefined,
    reason:args.reason ?? 'cli-state-bootstrap-prose',
  }));
  if (command === 'style') {
    const opts={source:args.source ?? 'drafts',from:Number(args.from ?? 0)||undefined,to:Number(args.to ?? 0)||undefined,save:args.save!==false};
    if (!sub || sub === 'audit') return printJson(await styleAudit(opts));
    if (sub === 'fingerprint') return printJson(await buildStyleFingerprint(opts));
    throw new Error('Subcommand style không hợp lệ.');
  }
  if (command === 'semantic-audit') return printJson(await semanticChapterAudit({from:Number(args.from ?? 0)||undefined,to:Number(args.to ?? 0)||undefined,ai:Boolean(args.ai),save:args.save!==false}));
  if (command === 'sync') return printJson(await syncStoryKnowledge({force:Boolean(args.force),reason:'cli-sync'}));
  if (command === 'ollama') {
    if (!sub || sub === 'status') return printJson(await ollamaStatus());
    if (sub === 'runs') return printJson(await listOllamaRuns({limit:Number(args.limit??50)}));
    throw new Error('Subcommand ollama không hợp lệ.');
  }
  if (command === 'story-index') return printJson(await buildStoryIndex({force:Boolean(args.force)}));
  if (command === 'story-search') return printJson(await searchStoryKnowledge(args.query??'',{limit:Number(args.limit??30),categories:args.category ? String(args.category).split(',').map((x)=>x.trim()).filter(Boolean) : null,pathPrefix:args.pathPrefix??null}));
  if (command === 'idea') {
    if (!sub || sub === 'list') return printJson(await listIdeas({status:args.status??null,type:args.type??null,role:args.role??null,creativeScope:args.creativeScope??null,includeArchive:Boolean(args.includeArchive),full:Boolean(args.full)}));
    if (sub === 'search') return printJson(await searchIdeas({query:args.query??'',limit:Number(args.limit??8),status:args.status??null,type:args.type??null,role:args.role??null,creativeScope:args.creativeScope??null}));
    if (sub === 'show') return printJson(await showIdea(args));
    if (sub === 'add') return printJson(await addIdea(args));
    if (sub === 'edit') return printJson(await editIdea(args));
    if (sub === 'delete') return printJson(await deleteIdea(args));
    if (sub === 'sync') return printJson(await syncIdeaRegistry());
    throw new Error('Subcommand idea không hợp lệ.');
  }
  if (command === 'doctor') { const report=await storyDoctor({fix:Boolean(args.fix)}); printJson(report); if(!report.ok || (args.strict && report.counts.warnings)) process.exitCode=1; return; }
  if (command === 'derived') {
    if (sub === 'character-sync') return printJson(await syncOneCharacterWithAi(args));
    if (sub === 'timeline-sync') return printJson(await syncTimelineWithAi(args));
    throw new Error('Subcommand derived không hợp lệ.');
  }
  if (command === 'health') { await buildStoryIndex({force:Boolean(args.force ?? true)}); return printJson(await sourceStructureStatus()); }
  if (command === 'migrate') return printJson(await migrateInkosArtifacts({apply:Boolean(args.apply)}));
  if (command === 'validate') { const file=args._[1]??args.file; if(!file) throw new Error('Thiếu file cần validate.'); const result=await validateFile(file,args.type??null); printJson(result); if(!result.valid) process.exitCode=1; return; }
  if (command === 'audit') { const report=await deterministicAudit(); printJson(report); if(report.findings.some((x)=>x.severity==='critical')) process.exitCode=1; return; }
  if (command === 'state') return printJson(await deriveState());
  if (command === 'report') return printJson(await statusReport());
  if (command === 'snapshot') return printJson(await createSnapshot({name:args.name,files:args.files??args.file}));
  if (command === 'restore') return printJson(await restoreSnapshot({id:args.id??sub,dryRun:!args.apply,approved:Boolean(args.approved)}));
  if (command === 'job') {
    if (sub === 'create') return printJson(await createJob(args));
    if (sub === 'list' || sub === 'status') return printJson(await listJobs());
    if (sub === 'next') return printJson((await listJobs()).find((x)=>x.status==='pending')??null);
    if (sub === 'prompt') { const id=args._[2]??args.id; process.stdout.write(`${await exportJobPrompt(id)}\n`); return; }
    if (sub === 'move') return printJson(await moveJob(args.id??args._[2],args.status??args._[3],{error:args.error??null}));
    if (sub === 'recover') return printJson({recovered:await recoverJobs()});
    if (sub === 'run') { const id=args.id??args._[2]; const prompt=await exportJobPrompt(id); await moveJob(id,'running'); const result=runCodex(prompt,{timeoutMs:Number(args.timeout??900000)}); await moveJob(id,result.ok?'completed':'failed',{error:result.ok?null:{code:'CODEX_FAILED',message:result.stderr},result}); return printJson(result); }
    throw new Error('Subcommand job không hợp lệ.');
  }
  if (command === 'patch') {
    const file=args.file??args._[2];
    if(sub==='dry-run') return printJson(await patchDryRun(file));
    if(sub==='apply') return printJson(await applyPatch(file,{approved:Boolean(args.approved),dryRun:Boolean(args.dryRun)}));
    throw new Error('Subcommand patch không hợp lệ.');
  }
  if (command === 'git') {
    if(sub==='status') return process.stdout.write(gitCommand(['status','--short','--branch']).stdout);
    if(sub==='diff') return process.stdout.write(gitCommand(['diff','--']).stdout);
    if(sub==='message') { const diff=gitCommand(['diff','--stat']).stdout.trim(); process.stdout.write(`feat(novel-os): install local source-first writing studio\n\n${diff}\n`); return; }
    throw new Error('Subcommand git không hợp lệ.');
  }
  if (command === 'codex' && sub === 'status') return printJson(codexStatus());
  if (command === 'stale') { const file=args.file??sub; return printJson(await checkStale(file)); }
  throw new Error(`Command không hỗ trợ: ${command}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runCli().catch((error)=>{
    console.error(JSON.stringify({ok:false,error:{code:error.code??'NOVEL_OS_ERROR',message:error.message,details:error.details??null}},null,2));
    process.exitCode=1;
  });
}
