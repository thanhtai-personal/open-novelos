import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';

import {
  PROSE_ONLY_REVISION_CONTRACT,
  VIETNAMESE_CRITIC_CAPABILITY_CONTRACT,
  VIETNAMESE_REVISER_CAPABILITY_CONTRACT,
  WRITE_CHAPTER_QUALITY_OWNERSHIP,
} from './ollama-runtime.mjs';

for (const invariant of ['canon','POV knowledge','chronology','quan hệ/xưng hô','required outcome']) {
  assert.match(PROSE_ONLY_REVISION_CONTRACT,new RegExp(invariant,'i'));
  assert.match(VIETNAMESE_REVISER_CAPABILITY_CONTRACT,new RegExp(invariant,'i'));
}
assert.match(PROSE_ONLY_REVISION_CONTRACT,/continuity rewrite/i);
assert.match(VIETNAMESE_CRITIC_CAPABILITY_CONTRACT,/DIAGNOSE/i);
assert.match(VIETNAMESE_CRITIC_CAPABILITY_CONTRACT,/không tự viết lại/i);
assert.match(VIETNAMESE_REVISER_CAPABILITY_CONTRACT,/REWRITE/i);
assert.deepEqual(WRITE_CHAPTER_QUALITY_OWNERSHIP,{
  critic:{mode:'DIAGNOSE',vietnameseCapability:false},
  reviser:{mode:'REWRITE',vietnameseCapability:false},
  vietnameseFinal:{mode:'POLISH',lastMutatingSkill:true},
  independentVietnameseStage:true,
});

const runtimeSource=await fsp.readFile(new URL('./ollama-runtime.mjs',import.meta.url),'utf8');
assert.match(runtimeSource,/emitProgress\('vietnamese-final'/u);
assert.match(runtimeSource,/finalizeProseWithRollback/u);
assert.doesNotMatch(runtimeSource,/emitAiUsages\(['"]vietnamese-quality['"]/u);
assert.doesNotMatch(runtimeSource,/vietnameseQuality\s*:/u);
assert.doesNotMatch(runtimeSource,/emitProgress\(['"]critic-final['"]/u);
assert.doesNotMatch(runtimeSource,/autoVietnameseQuality/u);
assert.match(runtimeSource,/VIETNAMESE_CRITIC_CAPABILITY_CONTRACT/);
assert.match(runtimeSource,/VIETNAMESE_REVISER_CAPABILITY_CONTRACT/);

console.log('prose-quality-contract: PASS');

assert.match(runtimeSource,/proseVersions\[proseVersions\.length-1\]=draft/u);
