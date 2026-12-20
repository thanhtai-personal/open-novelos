import { UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { sessionFingerprint } from '@server/root/modules/auth/auth-session-revocation.util';

const token = `header.${Buffer.from(JSON.stringify({ session_id: 'session-1' })).toString('base64url')}.signature`;
const request = { headers: { authorization: `Bearer ${token}` } } as Request;

function createService() {
  const maybeSingle = jest.fn().mockResolvedValue({ data: null, error: null });
  const eq = jest.fn().mockReturnValue({ maybeSingle });
  const select = jest.fn().mockReturnValue({ eq });
  const upsert = jest.fn().mockResolvedValue({ error: null });
  const from = jest.fn().mockReturnValue({ select, upsert });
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
        from,
      }),
    } as never,
  );
  return { service, signOut, getUser, from, upsert, maybeSingle };
}

describe('AuthService logout revocation', () => {
  it('revokes Supabase refresh credentials and records the access session', async () => {
    const { service, signOut, upsert } = createService();
    await expect(service.signOut(request)).resolves.toEqual({ ok: true });
    expect(signOut).toHaveBeenCalledWith(token, 'local');
    expect(upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        session_fingerprint: sessionFingerprint(token),
      }),
      { onConflict: 'session_fingerprint' },
    );
  });

  it('denies a revoked access session even when Supabase still accepts its JWT', async () => {
    const { service, maybeSingle, getUser } = createService();
    maybeSingle.mockResolvedValue({
      data: { session_fingerprint: sessionFingerprint(token) },
      error: null,
    });
    await expect(service.requireUser(request)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(getUser).toHaveBeenCalledWith(token);
  });

  it('does not report logout success when refresh-token revocation fails', async () => {
    const { service, signOut, upsert } = createService();
    signOut.mockResolvedValue({ error: new Error('Auth unavailable') });
    await expect(service.signOut(request)).rejects.toThrow();
    expect(upsert).not.toHaveBeenCalled();
  });
});
