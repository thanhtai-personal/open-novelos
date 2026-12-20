import { sessionFingerprint } from '@server/root/modules/auth/auth-session-revocation.util';

function token(claims: Record<string, unknown>): string {
  return `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`;
}

describe('sessionFingerprint', () => {
  it('identifies refreshed access tokens from the same Supabase session', () => {
    const first = sessionFingerprint(
      token({ session_id: 'session-1', exp: 100 }),
    );
    const refreshed = sessionFingerprint(
      token({ session_id: 'session-1', exp: 200 }),
    );
    expect(first).toBe(refreshed);
    expect(first).toMatch(/^[a-f0-9]{64}$/u);
  });

  it('falls back to the token fingerprint when a legacy token has no session ID', () => {
    expect(sessionFingerprint(token({ sub: 'user-1' }))).not.toBe(
      sessionFingerprint(token({ sub: 'user-2' })),
    );
  });
});
