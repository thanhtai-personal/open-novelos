import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const root=await fsp.mkdtemp(path.join(os.tmpdir(),'novelos-writing-evaluation-'));
process.env.NOVEL_OS_ROOT=root;

try {
  const {
    createWritingEvaluationTemplate,
    settleWritingMemory,
    validateWritingEvaluation,
  }=await import('./writing-runtime.mjs');
  const {createOllamaWritingEvaluation}=await import('./ollama-runtime.mjs');

  const template=createWritingEvaluationTemplate({
    facets:['combat'],
    freshness:{sourceHash:'source-9',knowledgeVersion:'knowledge-9'},
  });
  assert.equal(template.kind,'writing-evaluation');
  assert.equal(template.overall,'warn');
  assert.deepEqual(template.freshness,{sourceHash:'source-9',knowledgeVersion:'knowledge-9'});
  assert.ok(template.dimensions.continuity);
  assert.ok(template.dimensions.spatialClarity);
  assert.deepEqual(Object.keys(template.repetitionSignals),[
    'phrases_recently_overused','character_gesture_overuse','metaphor_overuse','scene_opening_pattern',
    'scene_ending_pattern','dialogue_tags','favorite_adjectives',
  ]);
  assert.deepEqual(validateWritingEvaluation(template),[]);

  const valid={
    ...template,
    craftSignals:[{
      facet:'dialogue',
      observation:'Hai nhân vật lặp cùng một nhịp câu.',
      trend:'recurring',
      confidence:0.8,
      chapterRefs:[9],
      evidence:[{chapter:9,start:10,end:42}],
    }],
  };
  assert.deepEqual(validateWritingEvaluation(valid),[]);
  assert.ok(validateWritingEvaluation({...valid,overall:'unknown'}).length>0);
  assert.ok(validateWritingEvaluation({...valid,dimensions:{continuity:{status:'broken'}}}).length>0);
  assert.ok(validateWritingEvaluation({...valid,craftSignals:[{facet:'dialogue'}]}).length>0);
  assert.ok(validateWritingEvaluation({...valid,repetitionSignals:{phrases_recently_overused:'khẽ'}}).length>0);

  const ollamaEvaluation=createOllamaWritingEvaluation({
    taskId:'ollama-write-9',
    dimensionStatus:'pass',
    criticModel:'critic-model',
    segment:'01',
    sourceHash:'source-9',
    knowledgeVersion:'knowledge-9',
    critic:{issues:[]},
  });
  assert.deepEqual(validateWritingEvaluation(ollamaEvaluation),[]);
  assert.equal(ollamaEvaluation.kind,'writing-evaluation');
  assert.deepEqual(ollamaEvaluation.craftSignals,[]);

  const taskDir=path.join(root,'.novelos','runtime','tasks','invalid-writing-eval');
  await fsp.mkdir(taskDir,{recursive:true});
  await fsp.writeFile(path.join(taskDir,'writing-eval.json'),JSON.stringify({
    ...template,
    dimensions:{continuity:{status:'broken',note:''}},
  }),'utf8');

  const settled=await settleWritingMemory({
    taskId:'invalid-writing-eval',
    taskType:'write_chapter',
    delta:{},
    taskDir,
    range:{from:9,to:9},
    config:{writingRuntime:{requireScenePlan:false,requireWritingEval:true}},
  });
  assert.equal(settled.evaluationStored,false);
  assert.match(settled.warnings.join('\n'),/không đúng contract/iu);

  console.log('writing-evaluation-contract: PASS');
} finally {
  await fsp.rm(root,{recursive:true,force:true});
}
