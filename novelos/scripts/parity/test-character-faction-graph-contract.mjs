import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { analyzeStructuredSource } from '../../engine/lib/source-structure-runtime.mjs';
import { buildStoryGraphProjection, sourceNodeId } from '../../engine/lib/story-graph-runtime.mjs';
import { resolveRegisteredProjectRoot } from '../project-root.mjs';

const appRoot=path.resolve(process.cwd());
const projectRoot=resolveRegisteredProjectRoot(appRoot);
const characterRoot=path.join(projectRoot,'characters');
const factionFile=path.join(projectRoot,'canon','03-the-luc-ky-nghe','000_FACTION_GRAPH_CURRENT.md');

function walkMarkdown(root) {
  const out=[];
  for (const entry of fs.readdirSync(root,{withFileTypes:true})) {
    const full=path.join(root,entry.name);
    if (entry.isDirectory()) out.push(...walkMarkdown(full));
    else if (entry.isFile()&&entry.name.toLowerCase().endsWith('.md')) out.push(full);
  }
  return out;
}

function relative(file) {
  return path.relative(projectRoot,file).replaceAll('\\','/');
}

function normalize(value) {
  return String(value??'')
    .normalize('NFKD').toLowerCase()
    .replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d')
    .replace(/[*_`#]/g,'')
    .replace(/\s+[—–].*$/,'')
    .replace(/[^a-z0-9]+/g,' ')
    .trim();
}

const files=[...walkMarkdown(characterRoot),factionFile];
const analyses=files.map((file)=>analyzeStructuredSource(relative(file),fs.readFileSync(file,'utf8')));
const factionNodes=analyses.flatMap((row)=>row.factionNodes??[]);
const graph=await buildStoryGraphProjection({analyses,factionNodes});

const explicitOwners=analyses.filter((row)=>row.characterGraph?.sourceType==='character');
for (const row of explicitOwners) {
  assert.ok(
    graph.nodes.some((node)=>node.id===sourceNodeId(row.path)&&node.kind==='character'),
    `Character owner chưa materialize thành node: ${row.path}`
  );
}

const explicitCollections=analyses.filter((row)=>row.characterGraph?.sourceType==='character-collection');
for (const row of explicitCollections) {
  assert.ok(
    graph.nodes.some((node)=>node.id===sourceNodeId(row.path)&&node.kind==='character-collection'),
    `Character collection bị hiểu nhầm thành cá nhân: ${row.path}`
  );
}

assert.ok(factionNodes.length>=40,`Faction registry quá mỏng: ${factionNodes.length}`);
for (const faction of factionNodes) {
  const node=graph.nodes.find((item)=>item.id===faction.id&&item.kind==='faction');
  assert.ok(node,`Thiếu faction node ${faction.id}`);
  assert.equal(node?.data?.ownerSource,faction.sourceFile,`Faction node ${faction.id} phải giữ ownerSource để provenance/audit không bị mất.`);
  assert.ok(
    graph.edges.some((edge)=>edge.kind==='semantic_owner_source'&&edge.from===faction.id&&edge.to===sourceNodeId(faction.sourceFile)),
    `Faction node ${faction.id} thiếu semantic_owner_source tới registry owner.`
  );
}

assert.equal(
  graph.issues.filter((issue)=>issue.code==='character-faction-target-missing').length,
  0,
  'Có character relation trỏ tới faction node chưa tồn tại.'
);

const membershipEdges=graph.edges.filter((edge)=>edge.kind==='character_member_of_faction');
const affiliationEdges=graph.edges.filter((edge)=>edge.kind==='character_affiliated_with_faction');
assert.ok(membershipEdges.length>100,'Membership graph chưa bao phủ đủ character folders/owner relations.');
assert.ok(affiliationEdges.length>0,'Thiếu affiliated_with relations cho quan hệ không phải membership tĩnh.');

const collectionMemberEdges=graph.edges.filter((edge)=>edge.kind==='collection_has_member');
assert.ok(collectionMemberEdges.length>100,'Character collection chưa materialize đủ collection_has_member tới owner cá thể.');
assert.ok(
  collectionMemberEdges.every((edge)=>graph.nodes.some((node)=>node.id===edge.to&&node.kind==='character')),
  'collection_has_member phải trỏ tới individual character owner, không phải collection/router khác.'
);
const lacHongReadme=graph.nodes.find((node)=>node.id===sourceNodeId('characters/lac-hong-tien-mon/README.md'));
assert.notEqual(lacHongReadme?.kind,'character','README routing không được biến thành nhân vật cá thể.');
assert.notEqual(lacHongReadme?.kind,'character-collection','README không metadata semantic không được tạo collection giả.');

const compoundCollectionPath='characters/thien-dinh/021_Tu_Cuc_Thien_De_Va_Giang_Ma_Soai_Phu.md';
const compoundAnalysis=analyses.find((row)=>row.path===compoundCollectionPath);
assert.ok(compoundAnalysis,'Thiếu fixture compound sourceType.');
assert.deepEqual(compoundAnalysis.characterGraph?.sourceTypes,['character-collection','military-system']);
const compoundNode=graph.nodes.find((node)=>node.id===sourceNodeId(compoundCollectionPath));
assert.equal(compoundNode?.kind,'character-collection','Compound sourceType phải ưu tiên character-collection, không được rơi thành character cá thể.');
assert.deepEqual(compoundNode?.data?.sourceTypes,['character-collection','military-system']);

const ownerNames=new Set();
for (const row of analyses) {
  const node=graph.nodes.find((item)=>item.id===sourceNodeId(row.path));
  if (node?.kind!=='character') continue;
  const content=fs.readFileSync(path.join(projectRoot,row.path),'utf8');
  const h1=content.match(/^#\s+(.+)$/m)?.[1]??'';
  for (const variant of String(h1).split('/')) {
    const name=normalize(variant);
    if (name) ownerNames.add(name);
  }
}

for (const row of analyses.filter((item)=>[
  'character-template',
  'character-owner-registry',
  'character-owner-index',
  'character-system-projection',
  'character-projection',
  'source-routing-rule',
].includes(item.characterGraph?.sourceType))) {
  const node=graph.nodes.find((item)=>item.id===sourceNodeId(row.path));
  assert.notEqual(node?.kind,'character',`Non-owner character source bị hiểu nhầm thành cá thể: ${row.path}`);
}

function rosterTableNames(relativePath,startMarker='') {
  let content=fs.readFileSync(path.join(projectRoot,relativePath),'utf8');
  if (startMarker) {
    const index=content.indexOf(startMarker);
    if (index>=0) content=content.slice(index);
  }
  const names=[];
  for (const line of content.split(/\r?\n/)) {
    const match=line.match(/^\|\s*\*\*([^*|]+)\*\*\s*\|/);
    if (match) names.push(match[1].trim());
  }
  return names;
}

for (const [roster,startMarker] of [
  ['characters/010_Ban_Do_Mo_Rong_Cast_Phan_1.md','### 0A.'],
  ['characters/thien-nam-dao-vien/002_He_Thong_Nhan_Vat_Thien_Nam.md','## 1A.'],
  ['characters/lac-hong-tien-mon/README.md','## Danh lục nhân vật'],
]) {
  for (const name of rosterTableNames(roster,startMarker)) {
    const variants=String(name).split('/').map((item)=>normalize(item)).filter(Boolean);
    assert.ok(variants.some((variant)=>ownerNames.has(variant)),`${roster}: ${name} chưa có owner file riêng.`);
  }
}

assert.equal(graph.issues.filter((issue)=>issue.severity==='critical').length,0);

console.log(JSON.stringify({
  ok:true,
  contract:'character-owner-and-faction-graph',
  characterOwners:graph.nodes.filter((node)=>node.kind==='character').length,
  characterCollections:graph.nodes.filter((node)=>node.kind==='character-collection').length,
  factions:graph.nodes.filter((node)=>node.kind==='faction').length,
  membershipEdges:membershipEdges.length,
  affiliationEdges:affiliationEdges.length,
  collectionMemberEdges:collectionMemberEdges.length,
},null,2));
