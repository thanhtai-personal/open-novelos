import assert from 'node:assert/strict';
import {
  buildStoryGraphProjection,
  PROJECT_STYLE_NODE_ID,
  sourceNodeId
} from '../../engine/lib/story-graph-runtime.mjs';

function outline(id,{previousId=null,nextId=null}={}) {
  return {
    id,title:id,sourceFile:'canon/05-dan-y/test.md',line:1,type:'arc',status:'READY',
    parentId:null,previousId,nextId,
    arcRole:'arc role',startState:'s',nearDesire:'d',stakes:'stakes',opposition:'opposition',
    actionChain:'a',resistance:'r',turningPoint:'t',climax:'climax',endState:'e',
    relationshipMovement:'relationship',capabilityMovement:'capability',worldMovement:'world movement',
    readerFeeling:'f',mustDescribe:'m',describeLightly:'l',povKnowledge:'p',authorSecret:'secret',
    characterRefs:['characters/a.md'],worldRefs:['canon/01-nen-tang/world.md'],canonRefs:['canon/c1.md'],
    continuityIn:'in',continuityOut:'out',foreshadowIntent:'none',chapterizationGate:'READY',
    bugAudit:'ok',canonAudit:'ok',flowAudit:'ok',reviewState:'CLEAN_TEST',openDecisions:'none'
  };
}

const analyses=[
  {path:'canon/05-dan-y/test.md',kind:'outline',status:'healthy',links:[]},
  {path:'characters/a.md',kind:'character',status:'healthy',links:[]},
  {path:'canon/01-nen-tang/world.md',kind:'canon',status:'healthy',links:[]},
  {path:'canon/c1.md',kind:'canon',status:'healthy',links:[]},
  {path:'canon/03-the-luc-ky-nghe/011_Dan_Dao_Bach_Khoa.md',kind:'canon',status:'healthy',links:[]},
  {path:'canon/03-the-luc-ky-nghe/phap-bao/thien-nam/001_Trong_Dong_Dong_Son.md',kind:'canon',status:'healthy',links:[]},
  {path:'canon/03-the-luc-ky-nghe/phap-bao/001_Danh_Muc_Phap_Bao_Hong_Hoang.md',kind:'canon',status:'healthy',links:[]},
  {path:'canon/03-the-luc-ky-nghe/phap-bao/README.md',kind:'canon',status:'healthy',links:[]},
  {path:'canon/03-the-luc-ky-nghe/008_Ho_So_The_Luc.md',kind:'canon',status:'healthy',links:[]},
  {path:'canon/01-nen-tang/024_He_Thong_Tien_Chung_Huyen_Nguyen_Hon_Nguyen.md',kind:'canon',status:'healthy',links:[]},
  {path:'canon/06-danh-sach-chuong/000_GATE_CANON_TEST.md',kind:'canon',status:'healthy',links:[]},
  {path:'README.md',kind:'governance',status:'healthy',links:[]},
  {path:'canon/07-phuc-but/001.md',kind:'foreshadow',status:'healthy',links:[]},
  {path:'writing-profile/WRITING_INTELLIGENCE.md',kind:'writing-profile',status:'healthy',links:[]},
  {path:'writing-profile/voice/README.md',kind:'writing-profile',status:'healthy',links:[]},
  {path:'ideas/001_backlog.md',kind:'idea',status:'healthy',links:[]},
  {path:'@novelos/skills/fiction/SKILL.md',kind:'skill',status:'healthy',links:[]},
];

const graph=await buildStoryGraphProjection({
  analyses,
  outlineNodes:[outline('N1',{nextId:'N2'}),outline('N2',{previousId:'N1'})],
  chapterCards:[
    {chapter:1,title:'Một',file:'canon/06-danh-sach-chuong/current.md',line:1,outlineNodeIds:['N1']},
    {chapter:2,title:'Hai',file:'canon/06-danh-sach-chuong/current.md',line:2,outlineNodeIds:['N2']},
  ],
  foreshadowNodes:[
    {id:'FS-OPEN',title:'Chưa trả',sourceFile:'canon/07-phuc-but/001.md',line:3,placementOutlineIds:['N1'],payoffOutlineIds:[],placementChapters:[1],payoffChapters:[],note:''},
    {id:'FS-MAPPED',title:'Đã map nhưng chưa trả',sourceFile:'canon/07-phuc-but/001.md',line:7,placementOutlineIds:['N1'],payoffOutlineIds:['N2'],placementChapters:[1],payoffChapters:[],note:''},
    {id:'FS-PAID',title:'Đã trả',sourceFile:'canon/07-phuc-but/001.md',line:9,placementOutlineIds:['N1'],payoffOutlineIds:['N2'],placementChapters:[1],payoffChapters:[2],note:''},
  ],
  chapterUsageRows:[],
  sourceEdits:[
    {
      schemaVersion:'story-graph-source/v1',entity:'node',operation:'upsert',sourceFile:'story-graph/nodes/N1.json',
      node:{id:'N1',kind:'outline',subtype:'arc',label:'Arc đã chỉnh',status:'READY',data:{editorNote:'source riêng',next:'N2'}}
    },
    {
      schemaVersion:'story-graph-source/v1',entity:'node',operation:'upsert',sourceFile:'story-graph/nodes/SEM-PARTIAL.json',
      node:{
        id:'SEM-PARTIAL',kind:'canon',subtype:'semantic-test',label:'Semantic child hoàn chỉnh',
        data:{ownerSource:'canon/c1.md',semanticCoverage:'complete'}
      }
    },
    {
      schemaVersion:'story-graph-source/v1',entity:'node',operation:'upsert',sourceFile:'story-graph/nodes/SEM-OWNER-COMPLETE.json',
      node:{
        id:'SEM-OWNER-COMPLETE',kind:'canon',subtype:'semantic-test',label:'Owner đã semantic hóa đủ',
        data:{ownerSource:'canon/01-nen-tang/world.md',semanticOwnerCoverage:'complete'}
      }
    }
  ],
});

assert.equal(graph.coverage.ungraphedSourceFiles.length,0);
assert.equal(graph.nodes.find((node)=>node.id==='N1')?.label,'Arc đã chỉnh');
assert.equal(graph.nodes.find((node)=>node.id==='N1')?.provenance.editorSourceFile,'story-graph/nodes/N1.json');
assert.ok(graph.nodes.some((node)=>node.id===sourceNodeId('characters/a.md')&&node.kind==='character'));
assert.ok(graph.nodes.some((node)=>node.id===sourceNodeId('canon/06-danh-sach-chuong/000_GATE_CANON_TEST.md')&&node.kind==='canon'&&node.subtype==='canon-gate'));
assert.ok(graph.nodes.some((node)=>node.id===sourceNodeId('canon/03-the-luc-ky-nghe/011_Dan_Dao_Bach_Khoa.md')&&node.kind==='canon'&&node.subtype==='craft-canon'));
assert.ok(graph.nodes.some((node)=>node.id===sourceNodeId('canon/03-the-luc-ky-nghe/phap-bao/thien-nam/001_Trong_Dong_Dong_Son.md')&&node.kind==='artifact'&&node.subtype==='artifact-canon'));
assert.ok(graph.nodes.some((node)=>node.id===sourceNodeId('canon/03-the-luc-ky-nghe/phap-bao/001_Danh_Muc_Phap_Bao_Hong_Hoang.md')&&node.kind==='artifact-collection'&&node.subtype==='artifact-inventory'));
assert.ok(graph.nodes.some((node)=>node.id===sourceNodeId('canon/03-the-luc-ky-nghe/phap-bao/README.md')&&node.kind==='governance'&&node.subtype==='canon-routing-index'));
assert.ok(!graph.coverage.pendingSemanticMigrations.some((row)=>row.sourceFile==='canon/03-the-luc-ky-nghe/phap-bao/README.md'), 'Canon README/router không phải semantic migration bắt buộc');
assert.ok(graph.coverage.pendingSemanticMigrations.some((row)=>row.sourceFile==='canon/03-the-luc-ky-nghe/phap-bao/001_Danh_Muc_Phap_Bao_Hong_Hoang.md'), 'Inventory pháp bảo vẫn phải pending cho tới khi các artifact bên trong được semantic hóa đủ');
assert.ok(graph.nodes.some((node)=>node.id===sourceNodeId('canon/03-the-luc-ky-nghe/008_Ho_So_The_Luc.md')&&node.kind==='faction'));
assert.ok(graph.nodes.some((node)=>node.id===sourceNodeId('canon/01-nen-tang/024_He_Thong_Tien_Chung_Huyen_Nguyen_Hon_Nguyen.md')&&node.kind==='canon'), 'Tên Huyền Nguyên trong file công pháp không được tự biến source thành world node');
assert.ok(graph.nodes.some((node)=>node.id===sourceNodeId('ideas/001_backlog.md')&&node.kind==='idea'&&node.subtype==='creative-backlog'));
assert.ok(graph.nodes.some((node)=>node.id===sourceNodeId('@novelos/skills/fiction/SKILL.md')&&node.kind==='skill'&&node.subtype==='global-skill'));
assert.ok(!graph.coverage.pendingSemanticMigrations.some((row)=>row.sourceFile==='ideas/001_backlog.md'), 'Idea backlog không phải canon semantic migration bắt buộc');
assert.ok(!graph.coverage.pendingSemanticMigrations.some((row)=>row.sourceFile==='@novelos/skills/fiction/SKILL.md'), 'Global writing skill không phải story semantic migration bắt buộc');
assert.ok(graph.coverage.pendingSemanticMigrations.some((row)=>row.sourceFile==='canon/c1.md'), 'Một child semanticCoverage=complete không được làm owner biến mất khỏi pending');
assert.ok(!graph.coverage.pendingSemanticMigrations.some((row)=>row.sourceFile==='canon/01-nen-tang/world.md'), 'Chỉ semanticOwnerCoverage=complete mới được phép xác nhận owner đã semantic hóa đủ');
assert.ok(graph.edges.some((edge)=>edge.kind==='sequence_next'&&edge.scope==='outline'&&edge.from==='N1'&&edge.to==='N2'));
assert.ok(graph.nodes.filter((node)=>node.kind==='outline').every((node)=>node.subtype==='arc'));
assert.ok(!graph.edges.some((edge)=>edge.kind==='outline_parent'));
assert.ok(graph.edges.some((edge)=>edge.kind==='sequence_next'&&edge.scope==='chapter'&&edge.from==='CHAPTER-0001'&&edge.to==='CHAPTER-0002'));

const projectStyleNodes=graph.nodes.filter((node)=>node.id===PROJECT_STYLE_NODE_ID);
assert.equal(projectStyleNodes.length,1);
assert.equal(projectStyleNodes[0].kind,'style');
assert.equal(projectStyleNodes[0].subtype,'project-style');
assert.equal(projectStyleNodes[0].data.singletonKey,'project-writing-style');
const writingIntelligenceId=sourceNodeId('writing-profile/WRITING_INTELLIGENCE.md');
assert.ok(graph.nodes.some((node)=>node.id===writingIntelligenceId&&node.kind==='style'&&node.data.writingCategory==='writing-rule'));
assert.ok(graph.edges.some((edge)=>edge.kind==='style_includes'&&edge.from===PROJECT_STYLE_NODE_ID&&edge.to===writingIntelligenceId));

const open=graph.nodes.find((node)=>node.id==='FS-OPEN');
assert.equal(open.data.outlineMappingState,'INCOMPLETE_UNPAID');
assert.equal(open.data.narrativeState,'UNPAID');
assert.equal(open.data.lifecycleState,'INCOMPLETE_UNPAID');
assert.equal(open.status,'INCOMPLETE_UNPAID');
assert.ok(graph.edges.some((edge)=>edge.kind==='foreshadow_outline_placement'&&edge.from==='FS-OPEN'&&edge.to==='N1'));
assert.ok(!graph.edges.some((edge)=>edge.kind==='foreshadow_outline_payoff'&&edge.from==='FS-OPEN'));

const mapped=graph.nodes.find((node)=>node.id==='FS-MAPPED');
assert.equal(mapped.data.lifecycleState,'MAPPED_UNPAID');
assert.equal(mapped.status,'MAPPED_UNPAID');

const paid=graph.nodes.find((node)=>node.id==='FS-PAID');
assert.equal(paid.data.outlineMappingState,'MAPPED');
assert.equal(paid.data.narrativeState,'PAID');
assert.equal(paid.data.lifecycleState,'PAID');
assert.equal(paid.status,'PAID');
assert.ok(graph.edges.some((edge)=>edge.kind==='foreshadow_chapter_placement'&&edge.to==='CHAPTER-0001'));
assert.ok(graph.edges.some((edge)=>edge.kind==='foreshadow_chapter_payoff'&&edge.to==='CHAPTER-0002'));

const hierarchyGraph=await buildStoryGraphProjection({
  analyses,
  outlineNodes:[
    {...outline('S1'),type:'spine',parentId:null},
    {...outline('P1'),type:'phase',parentId:'S1',nextId:'P2'},
    {...outline('P2'),type:'phase',parentId:'S1',previousId:'P1'},
  ],
  chapterCards:[],
  foreshadowNodes:[],
  chapterUsageRows:[],
});
assert.ok(hierarchyGraph.edges.some((edge)=>edge.kind==='outline_parent'&&edge.from==='P1'&&edge.to==='S1'));
assert.equal(hierarchyGraph.linkedLists.outlineHierarchy.parentByChild.P1,'S1');
assert.deepEqual(hierarchyGraph.linkedLists.outlineHierarchy.childrenByParent.S1,['P1','P2']);
assert.equal(hierarchyGraph.linkedLists.outlineHierarchy.depths.P1,1);
assert.deepEqual(hierarchyGraph.linkedLists.outline[0].nodeIds,['S1','P1','P2']);
assert.equal(hierarchyGraph.nodes.find((node)=>node.id==='S1').data.next,'P1');
assert.equal(hierarchyGraph.nodes.find((node)=>node.id==='P1').data.next,'P2');
assert.equal(hierarchyGraph.nodes.find((node)=>node.id==='P2').data.next,null);

const missingParentGraph=await buildStoryGraphProjection({
  analyses,
  outlineNodes:[{...outline('N1'),type:'phase',parentId:'MISSING'}],
  chapterCards:[],
  foreshadowNodes:[],
  chapterUsageRows:[],
});
assert.ok(missingParentGraph.issues.some((issue)=>issue.code==='outline-parent-missing'&&issue.severity==='warning'));

const parentCycleGraph=await buildStoryGraphProjection({
  analyses,
  outlineNodes:[
    {...outline('N1'),type:'phase',parentId:'N2'},
    {...outline('N2'),type:'spine',parentId:'N1'},
  ],
  chapterCards:[],
  foreshadowNodes:[],
  chapterUsageRows:[],
});
assert.ok(parentCycleGraph.issues.some((issue)=>issue.code==='outline-parent-cycle'&&issue.severity==='critical'));

const dirtyReviewGraph=await buildStoryGraphProjection({
  analyses,
  outlineNodes:[{...outline('N1'),reviewState:'DIRTY_AFTER_CANON_FIX'}],
  chapterCards:[],
  foreshadowNodes:[],
  chapterUsageRows:[],
});
assert.ok(!dirtyReviewGraph.issues.some((issue)=>issue.severity==='critical'&&/review/i.test(issue.code)), 'review readiness không được trở thành hard workflow gate');

const explicitReadyGateGraph=await buildStoryGraphProjection({
  analyses,
  outlineNodes:[{...outline('N1'),chapterizationGate:'READY_FOR_CHAPTERIZATION'}],
  chapterCards:[],
  foreshadowNodes:[],
  chapterUsageRows:[],
});
assert.equal(explicitReadyGateGraph.nodes.find((node)=>node.id==='N1')?.data.readyForChapterization,true);

const fakeCanonLinkGraph=await buildStoryGraphProjection({
  analyses,
  outlineNodes:[{...outline('N1'),canonRefs:['README.md']}],
  chapterCards:[],
  foreshadowNodes:[],
  chapterUsageRows:[],
});
assert.ok(fakeCanonLinkGraph.issues.some((issue)=>issue.code==='outline-canon-target-not-canon-node'&&issue.severity==='critical'));
assert.ok(!fakeCanonLinkGraph.edges.some((edge)=>edge.kind==='outline_links_canon'&&edge.to===sourceNodeId('README.md')));

console.log(JSON.stringify({ok:true,contract:'unified-story-graph-hierarchical-outline-linked-lists-optional-foreshadow-edges'},null,2));
