import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldTrackProjectOpen } from './analytics-route-policy.mjs';

test('tracks a project only when entering it, not for each nested page', () => {
  const current = { projectId: 'story-1', consentRevision: 0 };
  assert.equal(shouldTrackProjectOpen(current, 'story-1', 0), false);
  assert.equal(shouldTrackProjectOpen(current, 'story-2', 0), true);
});

test('retries the current page event after analytics consent changes', () => {
  const current = { projectId: 'story-1', consentRevision: 0 };
  assert.equal(shouldTrackProjectOpen(current, 'story-1', 1), true);
});
