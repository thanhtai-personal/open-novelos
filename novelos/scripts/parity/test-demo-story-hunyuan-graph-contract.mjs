import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildGraphContextEnvelope } from '../../engine/lib/story-graph-context.mjs';
import { sourceNodeId } from '../../engine/lib/story-graph-runtime.mjs';
import { resolveRegisteredProjectRoot } from '../project-root.mjs';

const projectRoot=resolveRegisteredProjectRoot(path.resolve(process.cwd()));
const graphFile=path.join(projectRoot,'.novelos','state','graph','story-graph.json');
assert.ok(fs.existsSync(graphFile),'Cần chạy sync trước khi kiểm Hỗn Nguyên graph.');
const graph=JSON.parse(fs.readFileSync(graphFile,'utf8'));
const byId=new Map((graph.nodes??[]).map((node)=>[String(node.id),node]));
const edges=graph.edges??[];

function edge(kind,from,to) {
  return edges.find((item)=>item.kind===kind&&item.from===from&&item.to===to);
}
function mustNode(id) {
  const node=byId.get(id);
  assert.ok(node,`Thiếu semantic node ${id}`);
  return node;
}

const system=mustNode('CANON-HN-SYSTEM');
const root=mustNode('CANON-HN-HAC-CHUNG');
const spirit=mustNode('CANON-HN-KHI-LINH');
const seed=mustNode('CANON-HN-SEED-PACKAGE');
const pre=mustNode('STAGE-HN-DAN-NGUYEN-DUONG-CHUNG');
const entry=mustNode('STAGE-HN-PHA-CHUNG-SINH-CAN');
const seedling=mustNode('STAGE-HN-TIEN-MIAO');
const tree=mustNode('STAGE-HN-TIEN-THU');
const fruitStage=mustNode('STAGE-HN-TIEN-ANH-DAO-QUA');
const immortalInfant=mustNode('STAGE-HN-TIEN-ANH');

assert.equal(root.data?.conscious,false,'Hắc Chủng phải là căn cơ vô thức.');
assert.ok(!(seed.data?.aliases??[]).some((value)=>String(value).toLowerCase().includes('hạt ngủ')),'hạt ngủ là observer label, không phải canonical alias của Hỗn Nguyên hạt giống.');
const observerLabels=Array.isArray(seed.data?.observerLabels)?seed.data.observerLabels:[];
for (const label of ['hạt đen','hạt ngủ']) {
  const row=observerLabels.find((item)=>String(item?.label??'').toLowerCase()===label);
  assert.ok(row,`Thiếu observer label ${label}`);
  assert.equal(row.canonicalize,false,`Observer label ${label} không được tự canonicalize.`);
  assert.equal(row.referentStatus,'unresolved-at-observation');
}
assert.equal(pre.data?.preEntryStage,true);
assert.equal(pre.data?.majorStage,false);
assert.equal(entry.data?.majorStage,true);
assert.equal(fruitStage.data?.majorStage,true);
assert.equal(immortalInfant.data?.majorStage,false,'Tiên Anh là component, không phải đại cảnh độc lập.');

assert.ok(edge('precedes_entry_stage',pre.id,entry.id));
assert.ok(edge('progression_starts_at',root.id,entry.id),'Hắc Chủng phải bắt đầu đại cảnh ở Phá Chủng Sinh Căn.');
assert.ok(!edge('progression_starts_at',root.id,pre.id),'Không được coi Dẫn Nguyên/Dưỡng Chủng là đại cảnh bắt đầu.');
assert.ok(edge('progresses_to',entry.id,seedling.id));
assert.ok(edge('progresses_to',tree.id,fruitStage.id));
assert.ok(!edge('progresses_to',tree.id,'MILESTONE-HN-DAO-HOA'),'Đạo Hoa là mốc nội tại, không phải đại cảnh kế Tiên Thụ.');
assert.ok(edge('component_of_stage','MILESTONE-HN-DAO-HOA',fruitStage.id));
assert.ok(edge('component_of_stage','MILESTONE-HN-DAO-QUA',fruitStage.id));
assert.ok(edge('component_of_stage',immortalInfant.id,fruitStage.id));

const gradeIds=['BACH','THANH','HOANG','XICH','TU','HAC'].map((name)=>`GRADE-HN-${name}`);
for (const id of gradeIds) mustNode(id);
for (let i=0;i<gradeIds.length-1;i+=1) assert.ok(edge('grade_rank_next',gradeIds[i],gradeIds[i+1]));
assert.ok(edge('instance_of_root_grade',root.id,'GRADE-HN-HAC'));
for (let level=1;level<=9;level+=1) mustNode(`STAGE-HN-THIEN-DAO-CAP-${level}`);
assert.ok(edge('rank_next','STAGE-HN-THIEN-DAO-CAP-8','STAGE-HN-THIEN-DAO-CAP-9'));

const owner003=sourceNodeId('canon/01-nen-tang/003_He_Thong_Tu_Luyen_Chinh_Thuc.md');
const owner024=sourceNodeId('canon/01-nen-tang/024_He_Thong_Tien_Chung_Huyen_Nguyen_Hon_Nguyen.md');
const ownerLts=sourceNodeId('canon/02-tuyen-lac-tam-son/024_Cong_Phap_Chinh_Quy_Lac_Tam_Son.md');
for (const owner of [owner003,owner024,ownerLts]) {
  mustNode(owner);
  assert.ok(edge('semantic_owner_source',root.id,owner),`Hắc Chủng thiếu owner provenance ${owner}`);
  assert.ok(edge('semantic_owner_source',spirit.id,owner),`Khí Linh thiếu owner provenance ${owner}`);
}

const lts=sourceNodeId('characters/001_Lac_Tam_Son.md');
const ngg=sourceNodeId('characters/thien-nam-dao-vien/001_Ngo_Ngoc_Giao.md');
assert.ok(edge('character_has_cultivation_root',lts,root.id));
assert.ok(edge('character_bound_to_system_spirit',lts,spirit.id));
assert.ok(edge('character_carries_system_package',lts,seed.id));
const relationship=edge('relationship_romantic_partner',lts,ngg);
assert.ok(relationship);
assert.equal(relationship.activeFromChapter,220);
assert.equal(relationship.activeToChapter,325);
assert.equal(relationship.endedBy,'death');

let chapter2=null;
if (byId.has('CHAPTER-0002')) {
  chapter2=buildGraphContextEnvelope({
    graph,
    taskType:'write_chapter',
    anchorNodeIds:['CHAPTER-0002'],
    knowledgeVersion:'contract-test',
  });
  assert.equal(chapter2.valid,true);
  assert.equal(chapter2.contextChapter,2);
  for (const source of [
    'canon/01-nen-tang/003_He_Thong_Tu_Luyen_Chinh_Thuc.md',
    'canon/01-nen-tang/024_He_Thong_Tien_Chung_Huyen_Nguyen_Hon_Nguyen.md',
    'canon/02-tuyen-lac-tam-son/024_Cong_Phap_Chinh_Quy_Lac_Tam_Son.md',
  ]) assert.ok(chapter2.sourcePaths.includes(source),`Context chương 2 thiếu owner ${source}`);
  for (const source of [
    'canon/01-nen-tang/003_He_Thong_Tu_Luyen_Chinh_Thuc.md',
    'canon/01-nen-tang/024_He_Thong_Tien_Chung_Huyen_Nguyen_Hon_Nguyen.md',
    'canon/02-tuyen-lac-tam-son/024_Cong_Phap_Chinh_Quy_Lac_Tam_Son.md',
  ]) assert.ok(chapter2.requiredSourcePaths.includes(source),`Required semantic source chương 2 thiếu ${source}`);
  for (const id of ['CANON-HN-HAC-CHUNG','CANON-HN-KHI-LINH','CANON-HN-SEED-PACKAGE']) {
    assert.ok(chapter2.requiredSemanticEvidence.some((item)=>item.id===id),`Context chương 2 thiếu required semantic evidence ${id}`);
  }
  assert.equal(chapter2.requiredSemanticEvidence.find((item)=>item.id==='CANON-HN-HAC-CHUNG')?.data?.conscious,false);

  for (const id of ['CHARSTATE-LTS-P1-END','CHARSTATE-NGG-P1-END','STAGE-HN-TIEN-THU','STRUCT-HN-TIEN-LUAN']) {
    assert.ok(!chapter2.contextNodeIds.includes(id),`Context chương 2 bị rò future state ${id}`);
  }
} else {
  const chapterListOwner=fs.readFileSync(path.join(projectRoot,'canon','06-danh-sach-chuong','README.md'),'utf8');
  assert.match(chapterListOwner,/NO CURRENT CHAPTER LIST\s+[—-]\s+AUTHOR RESET/,'Chỉ được bỏ contract context chương 2 khi source owner xác nhận author reset.');
}

assert.ok(graph.coverage?.pendingSemanticMigrations?.some((row)=>
  row.sourceFile==='canon/01-nen-tang/024_He_Thong_Tien_Chung_Huyen_Nguyen_Hon_Nguyen.md'
),'Owner Hỗn Nguyên chưa được tuyên bố semantic complete; audit phải tiếp tục báo partial thay vì false-green.');

console.log(JSON.stringify({
  ok:true,
  contract:'thien-dao-hunyuan-graph',
  graphStatus:graph.status,
  semanticNodes:[system.id,root.id,spirit.id,fruitStage.id].length,
  contextChapter2Sources:chapter2?.sourcePaths.length??0,
  chapterListReset:chapter2===null,
},null,2));
