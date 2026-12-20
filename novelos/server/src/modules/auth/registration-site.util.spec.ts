import {
  normalizeRegistrationSite,
  resolveRegistrationSite,
} from '@server/root/modules/auth/registration-site.util';

describe('registration site attribution', () => {
  it('accepts only the two known site identifiers', () => {
    expect(normalizeRegistrationSite('novelos')).toBe('novelos');
    expect(normalizeRegistrationSite('demo_story')).toBe(
      'demo_story',
    );
    expect(normalizeRegistrationSite('admin')).toBeNull();
  });

  it('falls back to unknown when the source header is absent or invalid', () => {
    expect(resolveRegistrationSite(undefined)).toBe('unknown');
    expect(resolveRegistrationSite('forged-site')).toBe('unknown');
  });

  it('normalizes a valid source header without changing its identity', () => {
    expect(resolveRegistrationSite('  novelos  ')).toBe('novelos');
    expect(resolveRegistrationSite('DEMO_STORY')).toBe(
      'demo_story',
    );
  });
});
