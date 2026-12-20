import assert from 'node:assert/strict';
import test from 'node:test';

import { candidateAverageScore, latestLivingOutlineSession } from './livingOutlineSession.mjs';

const session = {
  schemaVersion: 'living-outline/v1',
  sessionId: 'living-outline-1',
  status: 'ROUTE_SELECTED',
  candidates: [],
};

test('reads the latest living-outline session from direct and engineering job results', () => {
  const jobs = [
    { createdAt: '2026-09-13T01:00:00.000Z', status: 'completed', result: { livingOutlineSession: session } },
    { createdAt: '2026-09-13T00:00:00.000Z', status: 'completed', result: { ...session, status: 'CANDIDATES_READY' } },
  ];
  assert.equal(latestLivingOutlineSession(jobs)?.status, 'ROUTE_SELECTED');
});

test('averages the ten candidate evaluation dimensions', () => {
  assert.equal(candidateAverageScore({
    characterTruth: 5,
    agency: 4,
    worldAutonomy: 3,
    causalDensity: 4,
    readerPull: 5,
    surpriseInevitability: 4,
    progressionIntegrity: 3,
    longTermGenerativity: 5,
    residueQuality: 4,
    canonSafety: 5,
  }), 4.2);
});
