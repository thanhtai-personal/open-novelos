#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname=path.dirname(fileURLToPath(import.meta.url));
const appRoot=path.resolve(__dirname,"../..");
const repoRoot=path.resolve(appRoot,"..");
const args=process.argv.slice(2);
function arg(name,fallback=null){ const at=args.indexOf(name); return at>=0&&args[at+1]?args[at+1]:fallback; }
const registry=JSON.parse(fs.readFileSync(path.join(appRoot,"config","projects.json"),"utf8"));
const projectId=arg("--project",registry.defaultProjectId);
const project=registry.projects.find((row)=>row.id===projectId);
if(!project) throw new Error(`Không tìm thấy project ${projectId}.`);

function run(label,cmd,cmdArgs,{json=false,cwd=repoRoot,env=process.env,timeout=300000}={}){
  const r=spawnSync(cmd,cmdArgs,{cwd,env,encoding:"utf8",maxBuffer:64*1024*1024,timeout});
  if(r.status!==0){
    console.error(`FAIL ${label}`);
    if(r.stdout) console.error(r.stdout.trim());
    if(r.stderr) console.error(r.stderr.trim());
    process.exitCode=1; return null;
  }
  let data=r.stdout.trim();
  if(json&&data){try{data=JSON.parse(data);}catch{console.error(`FAIL ${label}: output không phải JSON`);process.exitCode=1;return null;}}
  console.log(`PASS ${label}`); return data;
}

const cli=path.join(appRoot,"bin","novelos.mjs");
run("phase1 parity",process.execPath,[path.join(appRoot,"scripts/parity/run-parity-gates.mjs"),"--project",projectId]);

const syntaxFiles=[
  "engine/lib/narrative-history-runtime.mjs",
  "engine/lib/style-intelligence-runtime.mjs",
  "engine/lib/semantic-audit-runtime.mjs",
  "engine/lib/story-runtime.mjs",
  "engine/cli.mjs",
  "scripts/parity/run-phase2-endurance.mjs",
].map((x)=>path.join(appRoot,x));
for(const file of syntaxFiles) run(`syntax ${path.basename(file)}`,process.execPath,["--check",file]);

const semantic=run("semantic audit CURRENT",process.execPath,[cli,"--project",projectId,"semantic-audit"],{json:true});
if(semantic&&(semantic.counts?.critical||semantic.counts?.warnings)){
  console.error(`FAIL semantic CURRENT gate: ${JSON.stringify(semantic.counts)}`); process.exitCode=1;
}

const style=run("style audit CURRENT",process.execPath,[cli,"--project",projectId,"style","audit","--source","drafts"],{json:true});
if(style&&style.counts?.critical){ console.error(`FAIL style CURRENT critical: ${JSON.stringify(style.counts)}`); process.exitCode=1; }

const endurance=run("60-card / 20-prose rewrite endurance",process.execPath,[path.join(appRoot,"scripts/parity/run-phase2-endurance.mjs")],{json:true,timeout:300000});
if(endurance&&(!endurance.ok||endurance.chapterCards!==60||endurance.settledChapters!==20||endurance.narrativeHistoryValid!==20||endurance.doctor?.critical)){
  console.error(`FAIL endurance assertions: ${JSON.stringify(endurance)}`); process.exitCode=1;
}

const tsSyntaxProgram=`
const fs=require("fs"),path=require("path"),ts=require("typescript");
const files=JSON.parse(process.argv[1]);
let bad=0;
for(const file of files){
  const source=fs.readFileSync(file,"utf8");
  const out=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext},fileName:file,reportDiagnostics:true});
  const errors=(out.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error);
  if(errors.length){bad++; console.error(file,errors.map(d=>ts.flattenDiagnosticMessageText(d.messageText," ")).join("\\n"));}
}
process.exit(bad?2:0);
`;
const tsFiles=[
  path.join(appRoot,"web/src/modules/studio/domain/ai-jobs.types.ts"),
  path.join(appRoot,"web/src/modules/studio/infrastructure/ai-jobs.server.ts"),
  path.join(appRoot,"web/src/modules/studio/infrastructure/ai-jobs.functions.ts"),
  path.join(appRoot,"web/src/modules/studio/infrastructure/studio.functions.ts"),
  path.join(appRoot,"web/src/modules/studio/infrastructure/studio.server.ts"),
  path.join(appRoot,"web/src/modules/studio/presentation/components/AuthorWritingFlow.tsx"),
  path.join(appRoot,"web/src/modules/studio/presentation/components/tabs/ChapterListTab.tsx"),
  path.join(appRoot,"web/src/modules/studio/presentation/components/tabs/AuditTab.tsx"),
  path.join(appRoot,"web/src/modules/studio/presentation/components/tabs/StructureHealthTab.tsx"),
];
run("TS/TSX transpile syntax",process.execPath,["-e",tsSyntaxProgram,JSON.stringify(tsFiles)]);

const recoverySource=fs.readFileSync(path.join(appRoot,"web/src/modules/studio/infrastructure/ai-jobs.server.ts"),"utf8");
if(!recoverySource.includes("reconcileInterruptedJobs")||!recoverySource.includes("recoverAiChapterJobServer")||!recoverySource.includes("processAlive(job.pid)")){
  console.error("FAIL durable AI recovery static gate: thiếu reconcile/recover/PID recovery path."); process.exitCode=1;
}else console.log("PASS durable AI recovery static gate");

if(!process.exitCode){
  console.log(JSON.stringify({
    ok:true,projectId,
    semantic:{chapters:semantic?.chapterCount??0,counts:semantic?.counts??null},
    style:{chapters:style?.chapterCount??0,counts:style?.counts??null},
    endurance,
    gates:["phase1-parity","rewrite-history","approved-rebase","semantic-multi-chapter","style-fingerprint","60-card-20-prose-endurance","ts-syntax","durable-ai-recovery"]
  },null,2));
}
