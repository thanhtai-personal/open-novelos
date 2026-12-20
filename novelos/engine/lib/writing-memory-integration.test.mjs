import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const root=await fsp.mkdtemp(path.join(os.tmpdir(),'novelos-writing-memory-'));
process.env.NOVEL_OS_ROOT=root;

try {
  const { settleWritingMemory, loadWritingMemory }=await import('./writing-runtime.mjs');
  const taskDir=path.join(root,'.novelos','runtime','tasks','writing-memory-test');
  await fsp.mkdir(taskDir,{recursive:true});
  await fsp.writeFile(path.join(taskDir,'writing-eval.json'),JSON.stringify({
    schemaVersion:'1.1',overall:'warn',dimensions:{continuity:{status:'warn',note:''}},
    craftSignals:[{
      facet:'dialogue',observation:'Hai nhân vật vẫn dùng cùng nhịp câu trong một số lượt thoại.',
      trend:'recurring',confidence:0.82,chapterRefs:[8],evidence:[{chapter:8,start:14,end:58}],
    }],
    repetitionSignals:{
      phrases_recently_overused:['“khẽ” xuất hiện quá gần nhau'],
      character_gesture_overuse:[],metaphor_overuse:[],scene_opening_pattern:[],
      scene_ending_pattern:[],dialogue_tags:[],favorite_adjectives:[],
    },
  }),'utf8');

  const settled=await settleWritingMemory({
    taskId:'writing-memory-test',taskType:'write_chapter',delta:{},taskDir,range:{from:8,to:8},
    config:{writingRuntime:{requireScenePlan:false,requireWritingEval:true}},
  });
  assert.equal(settled.evaluationStored,true);
  assert.equal(settled.craftSignalsStored,2);

  const memory=await loadWritingMemory({facets:['dialogue']});
  assert.equal(memory.craftSignals.find((row)=>row.facet==='dialogue')?.trend,'recurring');
  const repetition=await loadWritingMemory({facets:['phrases_recently_overused']});
  assert.equal(repetition.craftSignals[0].facet,'phrases_recently_overused');
  await assert.rejects(fsp.access(path.join(root,'.novelos','state','narrative','current-state.json')));
  console.log('writing-memory-integration: PASS');
} finally {
  await fsp.rm(root,{recursive:true,force:true});
}
