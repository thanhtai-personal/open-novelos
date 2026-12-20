import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveRegisteredProjectRoot } from '../project-root.mjs';

const scriptDir=path.dirname(fileURLToPath(import.meta.url));
const appRoot=path.resolve(scriptDir,'../..');
const projectRoot=resolveRegisteredProjectRoot(appRoot);
process.env.NOVEL_OS_APP_ROOT=appRoot;
process.env.NOVEL_OS_ROOT=projectRoot;

const { syncStoryKnowledge }=await import('../../engine/lib/story-runtime.mjs');
const result=await syncStoryKnowledge({force:true,reason:'source-coverage-contract'});

assert.equal(result.coverage?.fullyCovered,true,'Sync phải tự chứng minh mọi source đã được phủ bởi các projection');
assert.deepEqual(result.coverage?.missingFromSourceIndex,[]);
assert.deepEqual(result.coverage?.missingFromStoryIndex,[]);
assert.deepEqual(result.coverage?.missingFromKnowledgeManifest,[]);
assert.deepEqual(result.coverage?.hashMismatches,[]);

const runtimeRoot=path.join(projectRoot,'.novelos');
const [sourceIndex,storyIndex,manifest,storyGraph]=await Promise.all([
  readJson(path.join(runtimeRoot,'indexes','source-index.json')),
  readJson(path.join(runtimeRoot,'indexes','story-section-index.json')),
  readJson(path.join(runtimeRoot,'state','knowledge','manifest.json')),
  readJson(path.join(runtimeRoot,'state','graph','story-graph.json')),
]);
const sourceRows=new Map((sourceIndex.entries??[]).map((row)=>[row.path,row.hash]));
const storyRows=new Map((storyIndex.files??[]).map((row)=>[row.path,row.hash]));
const manifestRows=new Map((manifest.files??[]).map((row)=>[row.path,row.hash]));

assert.deepEqual([...sourceRows.keys()].sort(),[...storyRows.keys()].sort(),'Hai index phải dùng chung source inventory');
assert.deepEqual([...storyRows.keys()].sort(),[...manifestRows.keys()].sort(),'Knowledge manifest phải phủ đúng inventory đã index');
for (const [source,hash] of storyRows) {
  assert.equal(sourceRows.get(source),hash,`source-index hash lệch: ${source}`);
  assert.equal(manifestRows.get(source),hash,`knowledge manifest hash lệch: ${source}`);
}

for (const required of [
  'DEMO_STORY_MASTER_SOURCE_FIRST_PROMPT.md',
  '.agents/skills/codex-story-os/SKILL.md',
]) {
  assert.ok(storyRows.has(required),`Thiếu source quản trị bắt buộc: ${required}`);
  assert.equal(storyIndex.files.find((row)=>row.path===required)?.category,'governance',`Sai retrieval authority: ${required}`);
  assert.equal(storyGraph.nodes.find((node)=>node.provenance?.sourceFile===required)?.kind,'governance',`Sai graph identity: ${required}`);
}

console.log(`Source sync coverage contract: OK (${storyRows.size} files)`);

async function readJson(file) {
  return JSON.parse(await fsp.readFile(file,'utf8'));
}
