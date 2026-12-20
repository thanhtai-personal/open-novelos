import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const root=await fs.mkdtemp(path.join(os.tmpdir(),'novelos-fresh-start-'));
process.env.NOVEL_OS_ROOT=root;
const narrativeRoot=path.join(root,'.novelos','state','narrative');
const historyRoot=path.join(narrativeRoot,'history');
await fs.mkdir(historyRoot,{recursive:true});

const write=async(file,value)=>{
  await fs.mkdir(path.dirname(file),{recursive:true});
  await fs.writeFile(file,`${JSON.stringify(value,null,2)}\n`,'utf8');
};

await write(path.join(narrativeRoot,'current-state.json'),{
  schemaVersion:'2.3',
  lastCompletedChapter:9,
  characters:{'Lạc Tam Sơn':{legacy:true}},
  locations:{},
  items:{},
  knowledge:{legacy:true},
  continuityMode:'prose-grounded-bootstrap',
  sourceKnowledgeVersion:'old-version',
  currentKnowledgeVersion:'old-version',
  stale:false,
});
await write(path.join(narrativeRoot,'chapter-summaries.json'),{schemaVersion:'2.3',rows:[{chapter:9,summary:'old'}]});
await write(path.join(narrativeRoot,'facts.json'),{schemaVersion:'2.3',rows:[{chapter:2,text:'old fact'}]});
await write(path.join(narrativeRoot,'hooks.json'),{schemaVersion:'2.3',rows:[{chapter:8,text:'old hook'}]});
await write(path.join(historyRoot,'index.json'),{
  schemaVersion:'1.0',
  chapters:{
    '1':{chapter:1,valid:false},
    '9':{chapter:9,valid:true},
  },
  bootstrap:{mode:'prose-grounded-bootstrap',throughChapter:9,knowledgeVersion:'old-version'},
  invalidations:[],
  updatedAt:null,
});
await write(path.join(historyRoot,'rebase-log.json'),{schemaVersion:'1.0',rows:[]});
await write(path.join(historyRoot,'prose-bootstrap-log.json'),{schemaVersion:'1.0',rows:[]});

const mod=await import(`../../engine/lib/narrative-history-runtime.mjs?fresh-start-test=${Date.now()}`);

await assert.rejects(
  ()=>mod.resetNarrativeProjectionToFreshStart({knowledgeVersion:'current-v3'}),
  (error)=>error?.code==='AUTHOR_APPROVAL_REQUIRED',
);

const result=await mod.resetNarrativeProjectionToFreshStart({
  knowledgeVersion:'current-v3',
  approved:true,
  reason:'rewrite from chapter 1',
});
assert.equal(result.ok,true);
assert.equal(result.mode,'fresh-start');
assert.equal(result.lastCompletedChapter,0);
assert.deepEqual(result.invalidatedHistoricalChapters,[1,9]);

const current=JSON.parse(await fs.readFile(path.join(narrativeRoot,'current-state.json'),'utf8'));
assert.equal(current.lastCompletedChapter,0);
assert.equal(current.continuityMode,'fresh-start');
assert.equal(current.continuitySource,null);
assert.equal(current.structuredStateCoverageFromChapter,1);
assert.equal(current.historyCoverageFromChapter,1);
assert.equal(current.bootstrapThroughChapter,0);
assert.deepEqual(current.bootstrapProseFiles,[]);
assert.equal(current.sourceKnowledgeVersion,'current-v3');
assert.equal(current.currentKnowledgeVersion,'current-v3');
assert.equal(current.stale,false);
assert.deepEqual(current.characters,{});
assert.deepEqual(current.knowledge,{});

for (const name of ['chapter-summaries.json','facts.json','hooks.json']) {
  const value=JSON.parse(await fs.readFile(path.join(narrativeRoot,name),'utf8'));
  assert.deepEqual(value.rows,[]);
  assert.equal(value.continuityMode,'fresh-start');
  assert.equal(value.structuredStateCoverageFromChapter,1);
  assert.equal(value.currentKnowledgeVersion,'current-v3');
}

const index=JSON.parse(await fs.readFile(path.join(historyRoot,'index.json'),'utf8'));
assert.equal(index.chapters['1'].valid,false);
assert.equal(index.chapters['9'].valid,false);
assert.equal(index.chapters['9'].replacedByFreshStart,true);
assert.equal(index.bootstrap,null);
assert.equal(index.freshStart.mode,'fresh-start');
assert.equal(index.freshStart.knowledgeVersion,'current-v3');

const log=JSON.parse(await fs.readFile(path.join(historyRoot,'prose-bootstrap-log.json'),'utf8'));
assert.equal(log.rows.length,1);
assert.equal(log.rows[0].mode,'fresh-start-reset');
assert.equal(log.rows[0].throughChapter,0);
assert.equal(log.rows[0].replaced.lastCompletedChapter,9);
assert.equal(log.rows[0].replaced.facts,1);
assert.equal(log.rows[0].replaced.hooks,1);

await fs.rm(root,{recursive:true,force:true});
console.log(JSON.stringify({ok:true,contract:'fresh-start-narrative-reset'},null,2));
