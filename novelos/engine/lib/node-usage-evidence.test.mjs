import assert from 'node:assert/strict';

import { validateNodeUsageEvidence } from './chapter-node-runtime.mjs';

assert.deepEqual(validateNodeUsageEvidence({
  outlineNodeIds:['OUTLINE-2'],
  canonNodeIds:['CANON-9'],
  evidence:[
    {nodeId:'OUTLINE-2',sourcePath:'manuscript/drafts/0002_Chuong-2.md',start:20,end:80},
    {nodeId:'CANON-9',sourcePath:'manuscript/drafts/0002_Chuong-2.md',start:120,end:186},
  ],
}),[]);

assert.deepEqual(
  validateNodeUsageEvidence({
    outlineNodeIds:['OUTLINE-2'],canonNodeIds:[],evidence:[],
  }),
  ['nodeUsage thiếu prose evidence cho node: OUTLINE-2.'],
);

assert.deepEqual(validateNodeUsageEvidence({outlineNodeIds:[],canonNodeIds:[],evidence:[]}),[]);

console.log('node-usage-evidence: PASS');
