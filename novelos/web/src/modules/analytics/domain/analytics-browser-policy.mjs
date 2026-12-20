export const ANALYTICS_CONSENT_STORAGE_KEY = 'novelos.analytics.consent';
const ANONYMOUS_ID_STORAGE_KEY = 'novelos.analytics.anonymous-id.v1';
const SESSION_STORAGE_KEY = 'novelos.analytics.session.v1';
const SESSION_INACTIVITY_MS = 30 * 60 * 1_000;

export function hasAnalyticsConsent(storage) {
  try {
    return storage.getItem(ANALYTICS_CONSENT_STORAGE_KEY) === 'granted';
  } catch {
    return false;
  }
}

export function getOrCreateAnalyticsIdentity({
  localStorage,
  sessionStorage,
  now,
  createId,
}) {
  const anonymousId = readValue(localStorage, ANONYMOUS_ID_STORAGE_KEY) || createId();
  writeValue(localStorage, ANONYMOUS_ID_STORAGE_KEY, anonymousId);

  const storedSession = readSession(sessionStorage);
  const sessionId =
    storedSession && now - storedSession.lastActivityAt <= SESSION_INACTIVITY_MS
      ? storedSession.id
      : createId();
  writeValue(
    sessionStorage,
    SESSION_STORAGE_KEY,
    JSON.stringify({ id: sessionId, lastActivityAt: now }),
  );
  return { anonymousId, sessionId };
}

function readSession(storage) {
  const raw = readValue(storage, SESSION_STORAGE_KEY);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    return typeof value?.id === 'string' && Number.isFinite(value?.lastActivityAt)
      ? value
      : null;
  } catch {
    return null;
  }
}

function readValue(storage, key) {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function writeValue(storage, key, value) {
  try {
    storage.setItem(key, value);
  } catch {
    // Blocked browser storage disables persistence without breaking the app.
  }
}
