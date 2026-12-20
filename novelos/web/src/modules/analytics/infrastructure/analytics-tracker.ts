import { initializeAuth, publicApiRequest } from '@/modules/auth/infrastructure/auth.gateway';
import { ANALYTICS_CONSENT_STORAGE_KEY, getOrCreateAnalyticsIdentity, hasAnalyticsConsent } from '@/modules/analytics/domain/analytics-browser-policy.mjs';
import type { AnalyticsEventName, AnalyticsTrackOptions } from '@/modules/analytics/domain/analytics.events';
export const ANALYTICS_CONSENT_CHANGED_EVENT = 'novelos:analytics-consent-changed';
type Consent = 'granted' | 'denied';
function enabled() { return import.meta.env.VITE_ANALYTICS_ENABLED?.trim().toLowerCase() !== 'false'; }
export function readAnalyticsConsent(): Consent | null { if (typeof window === 'undefined') return null; try { const value = window.localStorage.getItem(ANALYTICS_CONSENT_STORAGE_KEY); return value === 'granted' || value === 'denied' ? value : null; } catch { return null; } }
export function setAnalyticsConsent(value: Consent) { if (typeof window === 'undefined') return; try { window.localStorage.setItem(ANALYTICS_CONSENT_STORAGE_KEY, value); } catch { /* storage can be blocked */ } window.dispatchEvent(new CustomEvent(ANALYTICS_CONSENT_CHANGED_EVENT, { detail: value })); }
async function send<Name extends AnalyticsEventName>(name: Name, options: AnalyticsTrackOptions<Name>) {
  if (!enabled() || typeof window === 'undefined' || !hasAnalyticsConsent(window.localStorage)) return;
  await initializeAuth();
  const identity = getOrCreateAnalyticsIdentity({ localStorage: window.localStorage, sessionStorage: window.sessionStorage, now: Date.now(), createId: () => window.crypto.randomUUID() });
  const payload = { eventName: name, eventVersion: 1, ...identity, projectId: options.projectId, chapterId: options.chapterId, source: 'web', route: window.location.pathname, properties: options.properties, occurredAt: new Date().toISOString() };
  await publicApiRequest('/analytics/events', { method: 'POST', body: JSON.stringify(payload) });
}
export const analyticsClient = { track<Name extends AnalyticsEventName>(name: Name, options: AnalyticsTrackOptions<Name>) { void send(name, options).catch(() => { /* non-critical side effect */ }); } };
