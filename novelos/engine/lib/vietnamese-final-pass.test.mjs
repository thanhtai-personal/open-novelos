import assert from 'node:assert/strict';
import test from 'node:test';
import {applyVietnameseFinalPass,finalizeProseWithRollback} from './vietnamese-final-pass.mjs';

test('Vietnamese is the final prose-mutating pass with source hashes',()=>{
 const r=applyVietnameseFinalPass({before:'Lâm Tam Sơn bước đi.','proposed':'Lâm Tam Sơn thong thả bước đi.',
  language:'vi',sourceVersion:'RAW-v1',expectedSourceVersion:'RAW-v1'});
 assert.equal(r.evidence.stage,'VIETNAMESE_FINAL');
 assert.equal(r.evidence.no_material_change,false);
 assert.notEqual(r.evidence.inputHash,r.evidence.outputHash);
 assert.equal(r.evidence.semanticEquivalence,'PARTIAL_HEURISTIC');
});
test('no material issue -> no fictional rewrite',()=>{
 const r=applyVietnameseFinalPass({before:'Hắn im lặng.',proposed:'Hắn im lặng.',language:'vi'});
 assert.equal(r.prose,'Hắn im lặng.');
 assert.equal(r.evidence.no_material_change,true);
 assert.deepEqual(r.evidence.changedSpans,[]);
});
test('English bypasses Vietnamese stage',()=>{
 const r=applyVietnameseFinalPass({before:'He walks.','proposed':'Hắn bước đi.',language:'en'});
 assert.equal(r.prose,'He walks.');
 assert.equal(r.evidence.stage,'SKIPPED');
});
test('runtime rejects lost numerals, character names and polarity',()=>{
 assert.throws(()=>applyVietnameseFinalPass({before:'Lâm Tam Sơn có 3 linh thạch.',proposed:'Lâm Tam Sơn có 4 linh thạch.'}),/SEMANTIC_DRIFT/);
 assert.throws(()=>applyVietnameseFinalPass({before:'Lâm Tam Sơn không nói.',proposed:'Lâm Tam Sơn nói.'}),/SEMANTIC_DRIFT/);
 assert.throws(()=>applyVietnameseFinalPass({before:'Lâm Tam Sơn đến.',proposed:'Lâm Tam Tứ đến.'}),/SEMANTIC_DRIFT/);
});
test('source drift fails even when Vietnamese polish is unchanged',()=>{
 assert.throws(()=>applyVietnameseFinalPass({before:'Hắn ngồi.',proposed:'Hắn ngồi.',sourceVersion:'v1',expectedSourceVersion:'v2'}),/SOURCE_STALE/);
});
test('failed semantic pass rolls back to original prose without implicit settle',()=>{
 const r=finalizeProseWithRollback({before:'Lâm Tam Sơn có 3 linh thạch.',proposed:'Lâm Tam Sơn có 4 linh thạch.'});
 assert.equal(r.rolledBack,true);
 assert.equal(r.prose,'Lâm Tam Sơn có 3 linh thạch.');
 assert.equal(r.evidence.no_material_change,true);
});

test('rollback is explicit, not reported as a silent clean polish',()=>{
 const result=finalizeProseWithRollback({
    before:'Lâm Tam Sơn có 3 linh thạch.',
    proposed:'Lâm Tam Sơn có 4 linh thạch.',
    language:'vi',
 });
 assert.equal(result.evidence.status,'ROLLED_BACK');
 assert.equal(result.evidence.outputHash,result.evidence.inputHash);
 assert.match(result.evidence.rollbackReason,/SEMANTIC_DRIFT/u);
});
