import assert from 'node:assert/strict';
import {
  deriveChapterWriteEnvelope,
  validateChapterNodeUsage
} from '../../engine/lib/chapter-node-runtime.mjs';

const graph = {
  nodes: [
    {id:'N1',kind:'outline',subtype:'arc',label:'N1',status:'READY',provenance:{sourceFile:'canon/05-dan-y/test.md',line:1},data:{sourceAssertions:{nextId:'N2',previousId:null},readyForChapterization:true}},
    {id:'N2',kind:'outline',subtype:'arc',label:'N2',status:'READY',provenance:{sourceFile:'canon/05-dan-y/test.md',line:2},data:{sourceAssertions:{nextId:'N3',previousId:'N1'},readyForChapterization:true}},
    {id:'N3',kind:'outline',subtype:'arc',label:'N3',status:'READY',provenance:{sourceFile:'canon/05-dan-y/test.md',line:3},data:{sourceAssertions:{nextId:null,previousId:'N2'},readyForChapterization:true}},
    {id:'SRC--characters--a',kind:'character',subtype:'character',label:'A',status:'healthy',provenance:{sourceFile:'characters/a.md',line:1},data:{}},
    {id:'SRC--characters--b',kind:'character',subtype:'character',label:'B',status:'healthy',provenance:{sourceFile:'characters/b.md',line:1},data:{}},
    {id:'SRC--canon--world--w1',kind:'world',subtype:'canon',label:'W1',status:'healthy',provenance:{sourceFile:'canon/world/w1.md',line:1},data:{}},
    {id:'SRC--canon--world--w2',kind:'world',subtype:'canon',label:'W2',status:'healthy',provenance:{sourceFile:'canon/world/w2.md',line:1},data:{}},
    {id:'SRC--canon--c1',kind:'canon',subtype:'canon',label:'C1',status:'healthy',provenance:{sourceFile:'canon/c1.md',line:1},data:{}},
    {id:'SRC--canon--c2',kind:'canon',subtype:'canon',label:'C2',status:'healthy',provenance:{sourceFile:'canon/c2.md',line:1},data:{}},
    {id:'CHAPTER-0001',kind:'chapter',subtype:'settled',label:'Chương 1',status:'settled',provenance:{runtime:true},data:{chapter:1}},
    {id:'CHAPTER-0002',kind:'chapter',subtype:'planned',label:'Chương 2',status:'planned',provenance:{runtime:true},data:{chapter:2}},
  ],
  edges: [
    {id:'chapter-seq',kind:'sequence_next',scope:'chapter',from:'CHAPTER-0001',to:'CHAPTER-0002'},
    {id:'outline-seq-1',kind:'sequence_next',scope:'outline',from:'N1',to:'N2'},
    {id:'outline-seq-2',kind:'sequence_next',scope:'outline',from:'N2',to:'N3'},
    {id:'e1',kind:'outline_links_canon',from:'N1',to:'SRC--characters--a',role:'character'},
    {id:'e2',kind:'outline_links_canon',from:'N1',to:'SRC--canon--world--w1',role:'world'},
    {id:'e3',kind:'outline_links_canon',from:'N1',to:'SRC--canon--c1',role:'canon'},
    {id:'e4',kind:'outline_links_canon',from:'N2',to:'SRC--characters--b',role:'character'},
    {id:'e5',kind:'outline_links_canon',from:'N2',to:'SRC--canon--world--w2',role:'world'},
    {id:'e6',kind:'outline_links_canon',from:'N2',to:'SRC--canon--c2',role:'canon'},
  ],
  issues:[],
  linkedLists:{outline:[],chapter:{nodeCount:2,headIds:['CHAPTER-0001'],tailIds:['CHAPTER-0002'],nodeIds:['CHAPTER-0001','CHAPTER-0002']}}
};

const usage = {
  rows: [
    {
      chapter:1,
      chapterNodeId:'CHAPTER-0001',
      outlineNodeIds:['N1'],
      terminalOutlineNodeId:'N1',
      canonNodeIds:['SRC--characters--a','SRC--canon--world--w1','SRC--canon--c1']
    }
  ]
};

const envelope = deriveChapterWriteEnvelope({
  chapter:2,
  card:{outlineNodeIds:['N1','N2']},
  graph,
  usage,
});
assert.equal(envelope.valid,true);
assert.equal(envelope.previousChapter,1);
assert.equal(envelope.previousChapterNodeId,'CHAPTER-0001');
assert.deepEqual(envelope.candidateOutlineNodeIds,['N1','N2']);
assert.deepEqual(envelope.possibleTransitions,['stay','advance','bridge','off-plan']);
assert.ok(envelope.candidateCanonNodeIds.includes('SRC--characters--b'));

const advance = validateChapterNodeUsage({
  chapter:2,
  nodeUsage:{
    outlineNodeIds:['N2'],
    canonNodeIds:['SRC--characters--b','SRC--canon--world--w2','SRC--canon--c2'],
    evidence:[
      {nodeId:'N2',sourcePath:'manuscript/drafts/0002_Chuong-2.md',start:0,end:10},
      {nodeId:'SRC--characters--b',sourcePath:'manuscript/drafts/0002_Chuong-2.md',start:11,end:20},
      {nodeId:'SRC--canon--world--w2',sourcePath:'manuscript/drafts/0002_Chuong-2.md',start:21,end:30},
      {nodeId:'SRC--canon--c2',sourcePath:'manuscript/drafts/0002_Chuong-2.md',start:31,end:40},
    ]
  },
  envelope,
  graph,
});
assert.equal(advance.valid,true);
assert.equal(advance.row.transition,'advance');
assert.deepEqual(advance.row.outlineNodeIds,['N2']);
assert.deepEqual(advance.row.canonBindings.N2,['SRC--characters--b','SRC--canon--world--w2','SRC--canon--c2']);
assert.deepEqual(advance.row.sourceRefs.characters,['characters/b.md']);

const leakedPreload = validateChapterNodeUsage({
  chapter:2,
  nodeUsage:{
    outlineNodeIds:['N2'],
    canonNodeIds:['SRC--characters--a'],
    evidence:[
      {nodeId:'N2',sourcePath:'manuscript/drafts/0002_Chuong-2.md',start:0,end:10},
      {nodeId:'SRC--characters--a',sourcePath:'manuscript/drafts/0002_Chuong-2.md',start:11,end:20},
    ]
  },
  envelope,
  graph,
});
assert.equal(leakedPreload.valid,true);
assert.match(leakedPreload.warnings.join('\n'),/không được outline retained cấp/i);

const skipped = deriveChapterWriteEnvelope({
  chapter:2,
  card:{outlineNodeIds:['N3']},
  graph,
  usage,
});
assert.equal(skipped.valid,true);
assert.match(skipped.warnings.join('\n'),/đi ngoài current\/next outline node/i);

const bridge = validateChapterNodeUsage({
  chapter:2,
  nodeUsage:{
    outlineNodeIds:['N1','N2'],
    canonNodeIds:['SRC--characters--a','SRC--characters--b','SRC--canon--world--w2','SRC--canon--c1'],
    evidence:[
      {nodeId:'N1',sourcePath:'manuscript/drafts/0002_Chuong-2.md',start:0,end:10},
      {nodeId:'N2',sourcePath:'manuscript/drafts/0002_Chuong-2.md',start:11,end:20},
      {nodeId:'SRC--characters--a',sourcePath:'manuscript/drafts/0002_Chuong-2.md',start:21,end:30},
      {nodeId:'SRC--characters--b',sourcePath:'manuscript/drafts/0002_Chuong-2.md',start:31,end:40},
      {nodeId:'SRC--canon--world--w2',sourcePath:'manuscript/drafts/0002_Chuong-2.md',start:41,end:50},
      {nodeId:'SRC--canon--c1',sourcePath:'manuscript/drafts/0002_Chuong-2.md',start:51,end:60},
    ]
  },
  envelope,
  graph,
});
assert.equal(bridge.valid,true);
assert.equal(bridge.row.transition,'bridge');


const freeformEnvelope=deriveChapterWriteEnvelope({
  chapter:2,
  card:null,
  graph,
  usage:{rows:[]},
});
assert.equal(freeformEnvelope.valid,true);
assert.equal(freeformEnvelope.mode,'freeform');
assert.deepEqual(freeformEnvelope.candidateOutlineNodeIds,[]);
assert.match(freeformEnvelope.warnings.join('\n'),/không có chapter card/i);

const freeformUsage=validateChapterNodeUsage({
  chapter:2,
  nodeUsage:{outlineNodeIds:[],canonNodeIds:[]},
  envelope:freeformEnvelope,
  graph,
});
assert.equal(freeformUsage.valid,true);
assert.equal(freeformUsage.row.transition,'freeform');

console.log(JSON.stringify({ok:true,contract:'chapter-node-current-next-prune-canon-graph-provenance'},null,2));
