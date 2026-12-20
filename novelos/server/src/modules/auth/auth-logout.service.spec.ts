import { UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { sessionFingerprint } from '@server/root/modules/auth/auth-session-revocation.util';

const token = `header.${Buffer.from(JSON.stringify({ session_id: 'session-1' })).toString('base64url')}.signature`;
const request = { headers: { authorization: `Bearer ${token}` } } as Request;

function createService() {
  const revokeSession = jest.fn().mockResolvedValue(undefined);
  const isSessionRevoked = jest.fn().mockResolvedValue(false);
  const signOut = jest.fn().mockResolvedValue({ error: null });
  const getUser = jest.fn().mockResolvedValue({
    data: { user: { id: 'user-1', email: 'a@example.com' } },
    error: null,
  });
  const service = new AuthService(
    { supabaseUrl: 'https://example.supabase.co' } as never,
    {
      createServiceRoleClient: () => ({
        auth: { admin: { signOut }, getUser },
      }),
    } as never,
    { revokeSession, isSessionRevoked } as never,
  );
  return { service, signOut, getUser, revokeSession, isSessionRevoked };
}

describe('AuthService logout revocation', () => {
  it('records the access-session revocation and revokes Supabase refresh credentials', async () => {
    const { service, signOut, revokeSession } = createService();
    await expect(service.signOut(request)).resolves.toEqual({ ok: true });
    expect(revokeSession).toHaveBeenCalledWith(sessionFingerprint(token));
    expect(signOut).toHaveBeenCalledWith(token, 'local');
    expect(revokeSession.mock.invocationCallOrder[0]).toBeLessThan(
      signOut.mock.invocationCallOrder[0],
    );
  });

  it('denies a revoked access session even when Supabase still accepts its JWT', async () => {
    const { service, isSessionRevoked, getUser } = createService();
    isSessionRevoked.mockResolvedValue(true);
    await expect(service.requireUser(request)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(getUser).toHaveBeenCalledWith(token);
    expect(isSessionRevoked).toHaveBeenCalledWith(sessionFingerprint(token));
  });

  it('does not report logout success when refresh-token revocation fails, but keeps the API session revoked', async () => {
    const { service, signOut, revokeSession } = createService();
    signOut.mockResolvedValue({ error: new Error('Auth unavailable') });
    await expect(service.signOut(request)).rejects.toThrow();
    // The API session is denied first, so it stays revoked even though
    // Supabase refresh-token cleanup failed.
    expect(revokeSession).toHaveBeenCalledWith(sessionFingerprint(token));
  });
});
