import assert from 'node:assert/strict';
import { assertOutlineProposalSession, buildApprovedOutlineSourceRecords } from '../../engine/lib/outline-proposal-runtime.mjs';

const graph={
  generatedAt:'graph-v1',
  nodes:[
    {id:'OUTLINE-1',kind:'outline'},
    {id:'OUTLINE-2',kind:'outline'},
    {id:'CANON-1',kind:'canon'},
  ],
  edges:[
    {id:'EDGE-OLD',kind:'sequence_next',scope:'outline',from:'OUTLINE-1',to:'OUTLINE-2'},
  ],
};

const proposal={
  schemaVersion:'1.0',
  status:'proposal',
  proposalId:'outline-proposal-test',
  knowledgeVersion:'knowledge-v1',
  graphGeneratedAt:'graph-v1',
  anchorNodeId:'OUTLINE-1',
  anchorNextNodeId:'OUTLINE-2',
  node:{
    id:'OUTLINE-NEW',kind:'outline',subtype:'arc',label:'Arc mới',status:'READY',
    data:{readyForChapterization:true,arcRole:'Mở rộng xung đột'},
  },
  canonNodeIds:['CANON-1'],
};

const records=buildApprovedOutlineSourceRecords({proposal,graph,knowledgeVersion:'knowledge-v1'});
assert.equal(records.nodeRecord.record.node.id,'OUTLINE-NEW');
assert.equal(records.nodeRecord.record.node.status,'APPROVED');
assert.equal(records.nodeRecord.record.node.data.status,'APPROVED');
assert.equal(proposal.node.status,'READY');
assert.equal(records.nodeRecord.record.node.data.next,'OUTLINE-2');
assert.deepEqual(records.nodeRecord.record.node.data.canons,['CANON-1']);
assert.equal(records.nodeRecords.find((item)=>item.record.node.id==='OUTLINE-1').record.node.data.next,'OUTLINE-NEW');
assert.ok(records.nodeRecords.every((item)=>item.record.entity==='node'));

const unlinkedRecords=buildApprovedOutlineSourceRecords({
  proposal:{...proposal,node:{...proposal.node,id:'OUTLINE-UNLINKED'},canonNodeIds:[]},
  graph,
  knowledgeVersion:'knowledge-v1',
});
assert.ok(
  unlinkedRecords.nodeRecord.record.node.data.canons.length===0,
  'Outline node without actually-used canon must remain valid and must not receive a fabricated canon link.',
);

const rootRecords=buildApprovedOutlineSourceRecords({
  proposal:{
    ...proposal,
    proposalId:'outline-root-proposal-test',
    insertionMode:'root',
    anchorNodeId:null,
    anchorNextNodeId:null,
    node:{...proposal.node,id:'OUTLINE-ROOT-NEW'},
  },
  graph:{...graph,nodes:[{id:'CANON-1',kind:'canon'}],edges:[]},
  knowledgeVersion:'knowledge-v1',
});
assert.equal(rootRecords.nodeRecord.record.node.id,'OUTLINE-ROOT-NEW');
assert.equal(rootRecords.nodeRecord.record.node.data.next,null);
assert.equal(rootRecords.nodeRecords.length,1);

assert.throws(
  ()=>buildApprovedOutlineSourceRecords({proposal,graph:{...graph,generatedAt:'graph-v2'},knowledgeVersion:'knowledge-v1'}),
  /đã thay đổi/,
);
assert.throws(
  ()=>buildApprovedOutlineSourceRecords({proposal,graph,knowledgeVersion:'knowledge-v2'}),
  /knowledgeVersion/,
);

const sessionProposal={...proposal,sourceLivingOutlineSessionId:'living-outline-a'};
assert.equal(assertOutlineProposalSession(sessionProposal,'living-outline-a'),sessionProposal);
assert.throws(
  ()=>assertOutlineProposalSession(sessionProposal,'living-outline-b'),
  /không thuộc Living Outline session living-outline-b/,
);

console.log(JSON.stringify({ok:true,contract:'outline-proposal-approval-transaction'},null,2));
