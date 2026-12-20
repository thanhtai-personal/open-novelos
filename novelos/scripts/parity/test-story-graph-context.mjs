import assert from 'node:assert/strict';
import {
  PROJECT_STYLE_NODE_ID,
  sourceNodeId,
} from '../../engine/lib/story-graph-runtime.mjs';
import {
  buildGraphContextEnvelope,
  selectStrategicOutlineNodeIds,
} from '../../engine/lib/story-graph-context.mjs';
import { inferWritingFacets } from '../../engine/lib/writing-runtime.mjs';

const connectedCanon=sourceNodeId('canon/connected.md');
const unrelatedCanon=sourceNodeId('canon/unrelated.md');
const semanticOwner=sourceNodeId('canon/semantic-owner.md');
const semanticNode='CANON-SEMANTIC-EVENT';
const futureState='CANON-FUTURE-STATE';
const futureRelationship='CHAR-FUTURE-RELATIONSHIP';
const coreStyle=sourceNodeId('writing-profile/WRITING_INTELLIGENCE.md');
const combatStyle=sourceNodeId('writing-profile/craft/Combat.md');

const graph={
  nodes:[
    {id:'OUTLINE-1',kind:'outline',subtype:'arc',label:'Arc 1',status:'READY',provenance:{sourceFile:'canon/05-dan-y/arc.md'},data:{readyForChapterization:true}},
    {id:connectedCanon,kind:'canon',subtype:'canon',label:'Connected',status:'healthy',provenance:{sourceFile:'canon/connected.md'},data:{}},
    {id:unrelatedCanon,kind:'canon',subtype:'canon',label:'Unrelated',status:'healthy',provenance:{sourceFile:'canon/unrelated.md'},data:{}},
    {id:'CHAPTER-0002',kind:'chapter',subtype:'chapter',label:'Chương 2',status:'current',provenance:{sourceFile:'canon/chapter-list.md'},data:{chapter:2}},
    {id:semanticOwner,kind:'canon',subtype:'canon',label:'Semantic owner',status:'healthy',provenance:{sourceFile:'canon/semantic-owner.md'},data:{}},
    {id:semanticNode,kind:'canon',subtype:'semantic-rule',label:'Semantic event',status:'CURRENT',provenance:{sourceFile:'story-graph/nodes/semantic-event.json'},data:{ownerSources:['canon/semantic-owner.md'],summary:'Author truth for chapter 2',aliases:['observer wording'],dirty:true,dirtySources:['canon/semantic-owner.md']}},
    {id:futureState,kind:'canon',subtype:'character-state',label:'Future state',status:'CURRENT',provenance:{sourceFile:'story-graph/nodes/future-state.json'},data:{}},
    {id:futureRelationship,kind:'canon',subtype:'relationship',label:'Future relationship',status:'CURRENT',provenance:{sourceFile:'story-graph/nodes/future-relationship.json'},data:{}},
    {id:PROJECT_STYLE_NODE_ID,kind:'style',subtype:'project-style',label:'Phong cách dự án',status:'current',provenance:{runtime:true},data:{singletonKey:'project-writing-style'}},
    {id:coreStyle,kind:'style',subtype:'writing-rule',label:'Writing Intelligence',status:'healthy',provenance:{sourceFile:'writing-profile/WRITING_INTELLIGENCE.md'},data:{writingCategory:'writing-rule',singletonKey:'writing-style:writing-profile/WRITING_INTELLIGENCE.md'}},
    {id:combatStyle,kind:'style',subtype:'writing-craft',label:'Combat',status:'healthy',provenance:{sourceFile:'writing-profile/craft/Combat.md'},data:{writingCategory:'writing-craft',singletonKey:'writing-style:writing-profile/craft/Combat.md'}},
  ],
  edges:[
    {id:'outline-canon',kind:'outline_links_canon',from:'OUTLINE-1',to:connectedCanon,role:'canon'},
    {id:'semantic-event-ch2',kind:'awakens_in_chapter',from:semanticNode,to:'CHAPTER-0002',context:true},
    {id:'semantic-owner',kind:'semantic_owner_source',from:semanticNode,to:semanticOwner,role:'provenance'},
    {id:'future-state-ch2',kind:'character_has_canonical_state',from:connectedCanon,to:futureState,context:true,asOfChapter:330},
    {id:'future-relationship-ch2',kind:'relationship_romantic_partner',from:connectedCanon,to:futureRelationship,context:true,activeFromChapter:220,activeToChapter:325},
    {id:'style-core',kind:'style_includes',from:PROJECT_STYLE_NODE_ID,to:coreStyle},
    {id:'style-combat',kind:'style_includes',from:PROJECT_STYLE_NODE_ID,to:combatStyle},
  ],
};

const envelope=buildGraphContextEnvelope({
  graph,
  taskType:'chapter_list_edit',
  anchorNodeIds:['OUTLINE-1'],
  outlineNodeIds:['OUTLINE-1'],
  writingFacets:['combat'],
  knowledgeVersion:'kv-test',
});

assert.equal(envelope.valid,true);
assert.deepEqual(envelope.anchorNodeIds,['OUTLINE-1']);
assert.deepEqual(envelope.outlineNodeIds,['OUTLINE-1']);
assert.ok(envelope.canonNodeIds.includes(connectedCanon));
assert.deepEqual(envelope.primaryCanonNodeIds,[connectedCanon]);
assert.equal(envelope.contextPolicy.priority,'LINKED_PARENT_CONTEXT_FIRST');
assert.equal(envelope.contextPolicy.recordOnlyActuallyUsedCanonLinks,true);
assert.ok(!envelope.canonNodeIds.includes(unrelatedCanon));
assert.ok(envelope.styleNodeIds.includes(PROJECT_STYLE_NODE_ID));
assert.ok(envelope.styleNodeIds.includes(coreStyle));
assert.ok(envelope.styleNodeIds.includes(combatStyle));
assert.ok(envelope.sourcePaths.includes('canon/connected.md'));
assert.ok(!envelope.sourcePaths.includes('canon/unrelated.md'));
assert.equal(envelope.knowledgeVersion,'kv-test');

const chapterSemanticEnvelope=buildGraphContextEnvelope({
  graph,
  taskType:'write_chapter',
  anchorNodeIds:['CHAPTER-0002'],
  knowledgeVersion:'kv-semantic',
});
assert.equal(chapterSemanticEnvelope.valid,true);
assert.deepEqual(chapterSemanticEnvelope.dirtyNodeIds,[semanticNode]);
assert.equal(chapterSemanticEnvelope.epistemicPolicy?.dirtyNodesAreUnverified,true);
assert.ok(chapterSemanticEnvelope.contextNodeIds.includes(semanticNode),'Reverse context edge phải kéo semantic node vào chapter envelope.');
assert.ok(chapterSemanticEnvelope.canonNodeIds.includes(semanticNode),'Semantic canon node phải nằm trong canonNodeIds.');
assert.ok(chapterSemanticEnvelope.canonNodeIds.includes(semanticOwner),'Owner source node phải được kéo vào canonNodeIds.');
assert.ok(chapterSemanticEnvelope.contextCanonNodeIds.includes(semanticOwner),'Canon semantic không được giả làm liên kết canon trực tiếp của parent.');
assert.ok(chapterSemanticEnvelope.sourcePaths.includes('canon/semantic-owner.md'),'Owner canon source thật phải vào sourcePaths.');
assert.ok(chapterSemanticEnvelope.edgeIds.includes('semantic-event-ch2'));
assert.ok(chapterSemanticEnvelope.edgeIds.includes('semantic-owner'));
assert.ok(chapterSemanticEnvelope.requiredSourcePaths.includes('canon/semantic-owner.md'),'Semantic owner phải được đánh dấu required source.');
assert.ok(chapterSemanticEnvelope.requiredSemanticEvidence.some((item)=>item.id===semanticNode&&item.data?.summary==='Author truth for chapter 2'),'Semantic evidence phải được render thành dữ kiện, không chỉ ID/path.');
assert.equal(chapterSemanticEnvelope.epistemicPolicy?.povGated,true);
assert.equal(chapterSemanticEnvelope.epistemicPolicy?.observerLabelsAreCanonicalAliases,false);
assert.equal(chapterSemanticEnvelope.contextChapter,2);
assert.ok(!chapterSemanticEnvelope.contextNodeIds.includes(futureState),'State asOfChapter=330 không được rò vào context chương 2.');
assert.ok(!chapterSemanticEnvelope.contextNodeIds.includes(futureRelationship),'Quan hệ activeFromChapter=220 không được rò vào context chương 2.');

const missingAnchor=buildGraphContextEnvelope({graph,taskType:'outline_edit',anchorNodeIds:['MISSING']});
assert.equal(missingAnchor.valid,false);
assert.match(missingAnchor.errors.join('\n'),/MISSING/);

const outlineGraph={
  readyNodeIds:['OUTLINE-1','OUTLINE-2','OUTLINE-3','OUTLINE-4'],
  lists:[{nodeIds:['OUTLINE-1','OUTLINE-2','OUTLINE-3','OUTLINE-4']}],
};
const rangeGraph={
  nodes:[
    {id:'CHAPTER-0001',kind:'chapter',data:{chapter:1}},
    {id:'CHAPTER-0002',kind:'chapter',data:{chapter:2}},
  ],
  edges:[
    {kind:'chapter_candidate_outline',from:'CHAPTER-0001',to:'OUTLINE-1'},
    {kind:'chapter_candidate_outline',from:'CHAPTER-0002',to:'OUTLINE-2'},
  ],
};
assert.deepEqual(selectStrategicOutlineNodeIds({outlineGraph,graph:rangeGraph,from:2,to:2}),['OUTLINE-2']);
assert.deepEqual(selectStrategicOutlineNodeIds({outlineGraph,graph:rangeGraph,from:3,to:8}),['OUTLINE-2','OUTLINE-3']);
assert.deepEqual(selectStrategicOutlineNodeIds({outlineGraph,graph:{nodes:[],edges:[]},from:1,to:10}),['OUTLINE-1','OUTLINE-2']);
assert.deepEqual(selectStrategicOutlineNodeIds({outlineGraph,graph:rangeGraph,requestedNodeIds:['OUTLINE-4']}),['OUTLINE-4']);

assert.ok(!inferWritingFacets({query:'Kiểm tra graph context dàn ý và phong cách'}).includes('combat'));
assert.ok(inferWritingFacets({query:'Viết cảnh kiếm đấu trên lôi đài'}).includes('combat'));

console.log(JSON.stringify({ok:true,contract:'graph-context-envelope'},null,2));
