import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const root=await fsp.mkdtemp(path.join(os.tmpdir(),'novelos-continuity-rewind-'));
process.env.NOVEL_OS_ROOT=root;

try {
  const core=await import('./core.mjs');
  const history=await import('./narrative-history-runtime.mjs');
  const narrativeRoot=path.join(root,'.novelos','state','narrative');
  await fsp.mkdir(narrativeRoot,{recursive:true});
  await Promise.all([
    core.writeJson(history.CURRENT_STATE,{lastCompletedChapter:1,characters:{A:{location:'cổng thành'}}}),
    core.writeJson(history.SUMMARIES,{rows:[{chapter:1,summary:'A đến cổng thành.'}]}),
    core.writeJson(history.FACTS,{rows:[{subject:'A',predicate:'location',object:'cổng thành'}]}),
    core.writeJson(history.HOOKS,{rows:[{id:'H-1',text:'Lời hẹn',status:'open'}]}),
  ]);
  await history.snapshotNarrativeChapter(2,'before',{knowledgeVersion:'k-1'});
  await core.writeJson(history.CURRENT_STATE,{lastCompletedChapter:2,characters:{A:{location:'đại điện'}}});
  await history.snapshotNarrativeChapter(2,'after',{knowledgeVersion:'k-1'});
  await history.snapshotNarrativeChapter(3,'before',{knowledgeVersion:'k-1'});

  const result=await history.rewindNarrativeToBeforeChapter(2,{taskId:'rewrite-2'});
  const state=await core.readJson(history.CURRENT_STATE);
  const status=await history.narrativeHistoryStatus(3);
  assert.equal(result.restoredTo,1);
  assert.equal(state.lastCompletedChapter,1);
  assert.equal(state.rewritePendingFromChapter,2);
  assert.equal(status.valid,false);
  console.log('continuity-rewind-integration: PASS');
} finally {
  await fsp.rm(root,{recursive:true,force:true});
}
