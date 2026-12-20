import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const root=await fs.mkdtemp(path.join(os.tmpdir(),'novelos-prose-bootstrap-'));
process.env.NOVEL_OS_ROOT=root;
const narrativeRoot=path.join(root,'.novelos','state','narrative');
const historyRoot=path.join(narrativeRoot,'history');
await fs.mkdir(historyRoot,{recursive:true});

const write=async(file,value)=>{
  await fs.mkdir(path.dirname(file),{recursive:true});
  await fs.writeFile(file,`${JSON.stringify(value,null,2)}\n`,'utf8');
};
await write(path.join(narrativeRoot,'current-state.json'),{
  schemaVersion:'2.2',
  lastCompletedChapter:2,
  characters:{'Lạc Tam Sơn':{legacy:true}},
  locations:{},
  items:{},
  knowledge:{legacy:true},
  sourceKnowledgeVersion:'old-version',
  currentKnowledgeVersion:'new-version',
  stale:true,
});
await write(path.join(narrativeRoot,'chapter-summaries.json'),{schemaVersion:'2.2',rows:[{chapter:1,summary:'legacy'}]});
await write(path.join(narrativeRoot,'facts.json'),{schemaVersion:'2.2',rows:[{chapter:1,text:'legacy fact'}]});
await write(path.join(narrativeRoot,'hooks.json'),{schemaVersion:'2.2',rows:[{chapter:2,text:'legacy hook'}]});
await write(path.join(historyRoot,'index.json'),{
  schemaVersion:'1.0',
  chapters:{
    '1':{chapter:1,valid:true,beforeFile:'old-1-before.json',afterFile:'old-1-after.json'},
    '2':{chapter:2,valid:true,beforeFile:'old-2-before.json',afterFile:'old-2-after.json'},
    '3':{chapter:3,valid:true,beforeFile:'future-before.json',afterFile:'future-after.json'},
  },
  invalidations:[],
  updatedAt:null,
});
await write(path.join(historyRoot,'rebase-log.json'),{schemaVersion:'1.0',rows:[]});
await write(path.join(historyRoot,'prose-bootstrap-log.json'),{schemaVersion:'1.0',rows:[]});

const mod=await import(`../../engine/lib/narrative-history-runtime.mjs?prose-bootstrap-test=${Date.now()}`);

await assert.rejects(
  ()=>mod.bootstrapNarrativeProjectionFromProse({
    knowledgeVersion:'current-v2',
    throughChapter:2,
    proseFiles:['manuscript/drafts/00001.md','manuscript/drafts/00002.md'],
  }),
  (error)=>error?.code==='AUTHOR_APPROVAL_REQUIRED',
);

const result=await mod.bootstrapNarrativeProjectionFromProse({
  knowledgeVersion:'current-v2',
  throughChapter:2,
  approved:true,
  reason:'parity test',
  proseFiles:['manuscript/drafts/00001.md','manuscript/drafts/00002.md'],
});
assert.equal(result.ok,true);
assert.equal(result.mode,'prose-grounded-bootstrap');
assert.deepEqual(result.invalidatedLegacyHistoryChapters,[1,2]);

const current=JSON.parse(await fs.readFile(path.join(narrativeRoot,'current-state.json'),'utf8'));
assert.equal(current.lastCompletedChapter,2);
assert.equal(current.continuityMode,'prose-grounded-bootstrap');
assert.equal(current.continuitySource,'current-prose');
assert.equal(current.structuredStateCoverageFromChapter,3);
assert.equal(current.historyCoverageFromChapter,3);
assert.equal(current.bootstrapThroughChapter,2);
assert.equal(current.sourceKnowledgeVersion,'current-v2');
assert.equal(current.currentKnowledgeVersion,'current-v2');
assert.equal(current.stale,false);
assert.deepEqual(current.characters,{});
assert.deepEqual(current.knowledge,{});

for (const name of ['chapter-summaries.json','facts.json','hooks.json']) {
  const value=JSON.parse(await fs.readFile(path.join(narrativeRoot,name),'utf8'));
  assert.deepEqual(value.rows,[]);
  assert.equal(value.continuityMode,'prose-grounded-bootstrap');
  assert.equal(value.structuredStateCoverageFromChapter,3);
  assert.equal(value.currentKnowledgeVersion,'current-v2');
}

const index=JSON.parse(await fs.readFile(path.join(historyRoot,'index.json'),'utf8'));
assert.equal(index.chapters['1'].valid,false);
assert.equal(index.chapters['2'].valid,false);
assert.equal(index.chapters['3'].valid,true,'history sau bootstrap anchor không được tự invalid nếu ngoài phạm vi through');
assert.equal(index.bootstrap.throughChapter,2);
assert.equal(index.bootstrap.knowledgeVersion,'current-v2');

const log=JSON.parse(await fs.readFile(path.join(historyRoot,'prose-bootstrap-log.json'),'utf8'));
assert.equal(log.rows.length,1);
assert.equal(log.rows[0].replaced.lastCompletedChapter,2);
assert.equal(log.rows[0].replaced.facts,1);
assert.equal(log.rows[0].replaced.hooks,1);
assert.deepEqual(log.rows[0].proseFiles,['manuscript/drafts/00001.md','manuscript/drafts/00002.md']);

assert.ok(mod.narrativeRuntimeFiles().some((file)=>file.endsWith('/history/prose-bootstrap-log.json')||file.endsWith('\\history\\prose-bootstrap-log.json')));

await fs.rm(root,{recursive:true,force:true});
console.log(JSON.stringify({ok:true,contract:'prose-grounded-narrative-bootstrap'},null,2));
