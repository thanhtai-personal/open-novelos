import assert from 'node:assert/strict';

import { normalizeWritingCraftSignal } from './writing-runtime.mjs';

assert.deepEqual(
  normalizeWritingCraftSignal({
    facet:'dialogue',
    observation:'Distinct speakers are improving, but two exchanges still share the same cadence.',
    trend:'improving',
    confidence:0.78,
    chapterRefs:[4, 5],
    evidence:[{chapter:5,start:22,end:61}],
  }),
  {
    facet:'dialogue',
    observation:'Distinct speakers are improving, but two exchanges still share the same cadence.',
    trend:'improving',
    confidence:0.78,
    chapterRefs:[4,5],
    evidence:[{chapter:5,start:22,end:61}],
  },
);

assert.equal(normalizeWritingCraftSignal({facet:'dialogue',observation:'x',trend:'always',confidence:1.2,chapterRefs:[]}),null);

console.log('writing-craft-signal: PASS');
