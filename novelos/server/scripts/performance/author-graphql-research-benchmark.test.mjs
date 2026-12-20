import test from 'node:test';
import assert from 'node:assert/strict';
import { percentile, summariseSamples } from './author-graphql-research-benchmark.mjs';

test('nearest-rank p50/p95 and empty samples', () => {
  assert.equal(percentile([50,10,40,20,30], 50), 30);
  assert.equal(percentile([50,10,40,20,30], 95), 50);
  assert.equal(percentile([], 95), null);
});
test('summarises calls, time and payload without embedding returned story text', () => {
  assert.deepEqual(summariseSamples([
    { toolCalls: 2, elapsedMs: 10, responseBytes: 100, structuredBytes: 80 },
    { toolCalls: 2, elapsedMs: 50, responseBytes: 300, structuredBytes: 200 },
  ]), {
    count: 2, toolCalls: 2, latencyP50Ms: 10,
    latencyP95Ms: 50, resultP95Bytes: 300, structuredP95Bytes: 200,
  });
});
