export const REGISTRATION_SITE_HEADER = 'x-registration-site';

export const REGISTRATION_SITES = [
  'novelos',
  'demo_story',
  'unknown',
] as const;

export type RegistrationSite = (typeof REGISTRATION_SITES)[number];

export function normalizeRegistrationSite(
  value: unknown,
): Exclude<RegistrationSite, 'unknown'> | null {
  if (typeof value !== 'string') return null;

  const normalized = value.trim().toLowerCase();
  if (normalized === 'novelos' || normalized === 'demo_story') {
    return normalized;
  }
  return null;
}

export function resolveRegistrationSite(value: unknown): RegistrationSite {
  return normalizeRegistrationSite(value) ?? 'unknown';
}
