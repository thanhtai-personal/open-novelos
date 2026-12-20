import test from 'node:test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { executePackaging } from './creative-packaging-contract.mjs';
import { writePublicWikiProjection } from './public-wiki-projection.mjs';

const input={
  target:{type:'CHAPTER',id:'chapter-1'},sourceProseVersion:'prose-v2',
  currentProseVersion:'prose-v2',settledProseVersion:'prose-v2',publicationSafe:true,
  events:[{id:'e1',type:'hook-opened'}],hookOps:[{id:'h1'}],nodeUsage:{outlineNodeIds:['n1']},
  stateEvents:[{id:'s1'}],projection:{title:'Chương 1'},
};

test('PREVIEW returns projection without persistence',async()=>{
  let writes=0;
  const result=await executePackaging({...input,mode:'PREVIEW',persist:async()=>{writes+=1;}});
  assert.equal(writes,0);
  assert.equal(result.persisted,false);
  assert.deepEqual(result.events,input.events);
  assert.deepEqual(result.hookOps,input.hookOps);
  assert.deepEqual(result.nodeUsage,input.nodeUsage);
  assert.deepEqual(result.stateEvents,input.stateEvents);
});

test('PUBLISH_PACKAGE persists exactly once without inventing events',async()=>{
  let writes=0;
  const result=await executePackaging({...input,mode:'PUBLISH_PACKAGE',persist:async()=>{writes+=1;}});
  assert.equal(writes,1);
  assert.equal(result.persisted,true);
  assert.deepEqual(result.events,input.events);
});

test('packaging rejects stale source and semantic mutation',async()=>{
  await assert.rejects(()=>executePackaging({...input,mode:'PUBLISH_PACKAGE',sourceProseVersion:'old',persist:async()=>{}}),/stale/i);
  await assert.rejects(()=>executePackaging({...input,mode:'PREVIEW',semanticMutation:true}),/semantic/i);
  await assert.rejects(()=>executePackaging({...input,mode:'PUBLISH_PACKAGE',settledProseVersion:'prose-v1',persist:async()=>{}}),/settled/i);
});

test('reader-facing wiki projection obeys PREVIEW and PUBLISH_PACKAGE',async()=>{
  const root=await fsp.mkdtemp(path.join(os.tmpdir(),'novelos-packaging-'));
  try {
    await fsp.mkdir(path.join(root,'web'),{recursive:true});
    const graph={nodes:[],edges:[],fingerprint:'graph-v1'};
    const preview=await writePublicWikiProjection({root,graph,mode:'PREVIEW'});
    const target=path.join(root,'web','data','wiki','index.json');
    await assert.rejects(()=>fsp.access(target));
    assert.equal(preview.persisted,false);
    const published=await writePublicWikiProjection({root,graph,mode:'PUBLISH_PACKAGE'});
    await fsp.access(target);
    assert.equal(published.persisted,true);
  } finally {
    await fsp.rm(root,{recursive:true,force:true});
  }
});
