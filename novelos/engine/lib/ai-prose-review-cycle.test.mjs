import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MINIMUM_AI_CRITIC_REVISER_CYCLES,
  requiredAiCriticReviserCycles,
  maxAiCriticReviserPasses,
  needsAiProseRevision,
  proseReviewCycleEvidence,
} from './ai-prose-review-cycle.mjs';

test('adaptive prose review has no mandatory rewrites', () => {
  assert.equal(MINIMUM_AI_CRITIC_REVISER_CYCLES, 0);
  assert.equal(maxAiCriticReviserPasses(undefined), 1);
  assert.equal(requiredAiCriticReviserCycles(0), 0);
  assert.equal(requiredAiCriticReviserCycles(1), 1);
  assert.equal(requiredAiCriticReviserCycles(4), 4);
  assert.equal(requiredAiCriticReviserCycles(99), 6);
  assert.equal(needsAiProseRevision({pass:true, issues:[], strengths:['fine']}), false);
  assert.equal(needsAiProseRevision({pass:true, issues:['POV drift']}), true);
  assert.equal(needsAiProseRevision({pass:false, issues:[]}), true);
});

test('cycle evidence records ordered DIAGNOSE to REWRITE versions', () => {
  assert.deepEqual(proseReviewCycleEvidence({
    cycle: 2,
    critic: { issues: ['POV drift'] },
  }), {
    criticMode: 'DIAGNOSE',
    reviserMode: 'REWRITE',
    inputVersion: 'V1',
    outputVersion: 'V2',
    diagnosisSummary: 'POV drift',
    rewriteApplied: true,
  });
});
