import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ANALYTICS_CONSENT_STORAGE_KEY,
  getOrCreateAnalyticsIdentity,
  hasAnalyticsConsent,
} from './analytics-browser-policy.mjs';

function memoryStorage(entries = {}) {
  const values = new Map(Object.entries(entries));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test('creates a random anonymous id and a session id without fingerprinting', () => {
  const local = memoryStorage();
  const session = memoryStorage();
  const ids = ['anonymous-id', 'session-id'];
  const identity = getOrCreateAnalyticsIdentity({
    localStorage: local,
    sessionStorage: session,
    now: 1_000,
    createId: () => ids.shift(),
  });

  assert.deepEqual(identity, {
    anonymousId: 'anonymous-id',
    sessionId: 'session-id',
  });
});

test('renews the analytics session after 30 minutes of inactivity', () => {
  const local = memoryStorage({
    'novelos.analytics.anonymous-id.v1': 'anonymous-id',
  });
  const session = memoryStorage({
    'novelos.analytics.session.v1': JSON.stringify({
      id: 'expired-session',
      lastActivityAt: 1_000,
    }),
  });

  const identity = getOrCreateAnalyticsIdentity({
    localStorage: local,
    sessionStorage: session,
    now: 1_000 + 30 * 60 * 1_000 + 1,
    createId: () => 'renewed-session',
  });

  assert.equal(identity.sessionId, 'renewed-session');
});

test('requires explicit granted consent', () => {
  assert.equal(hasAnalyticsConsent(memoryStorage()), false);
  assert.equal(
    hasAnalyticsConsent(
      memoryStorage({ [ANALYTICS_CONSENT_STORAGE_KEY]: 'granted' }),
    ),
    true,
  );
});
