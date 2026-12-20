export const ANALYTICS_CONSENT_STORAGE_KEY: string;

type StorageLike = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export function hasAnalyticsConsent(storage: StorageLike): boolean;
export function getOrCreateAnalyticsIdentity(input: {
  localStorage: StorageLike;
  sessionStorage: StorageLike;
  now: number;
  createId: () => string;
}): { anonymousId: string; sessionId: string };
