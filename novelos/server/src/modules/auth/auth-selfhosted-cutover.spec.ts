import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { sessionFingerprint } from '@server/root/modules/auth/auth-session-revocation.util';

const accessToken = `header.${Buffer.from(JSON.stringify({ session_id: 'selfhosted-session-1' })).toString('base64url')}.signature`;

function createFixture() {
  const profile = {
    id: 'user-1',
    email: 'author@example.com',
    username: null,
    is_test_account: false,
    role: 'editor' as const,
    status: 'active' as const,
    display_name: 'Author',
    avatar_url: null,
    registration_site: 'novelos',
    vietnamese_author_conversation_enabled: null,
  };
  const repository = {
    findTestAccount: jest.fn().mockResolvedValue({
      id: 'reviewer-1',
      email: 'author@example.com',
    }),
    consumeLoginAttempt: jest.fn().mockResolvedValue(true),
    resolveAppUserForAuth: jest.fn((authUserId: string) =>
      Promise.resolve({
        ...profile,
        id: authUserId,
      }),
    ),
    updateRegistrationSiteIfUnknown: jest.fn(),
    recordLoginEvent: jest.fn().mockResolvedValue(undefined),
    revokeSession: jest.fn().mockResolvedValue(undefined),
    isSessionRevoked: jest.fn().mockResolvedValue(false),
    updateProfile: jest.fn().mockResolvedValue(true),
    setAuthorConversationPreference: jest.fn().mockResolvedValue(true),
    updateAvatar: jest.fn().mockResolvedValue(true),
    requestAuthorAccess: jest.fn().mockResolvedValue(undefined),
    listLoginHistory: jest.fn().mockResolvedValue([]),
  } as unknown as AuthRepository;

  const signInWithPassword = jest.fn().mockResolvedValue({
    data: {
      user: {
        id: 'reviewer-1',
        email: 'author@example.com',
        email_confirmed_at: '2026-11-01T00:00:00.000Z',
      },
      session: { access_token: 'signed-in-token' },
    },
    error: null,
  });
  const signOut = jest.fn().mockResolvedValue({ error: null });
  const getUser = jest.fn().mockResolvedValue({
    data: { user: { id: 'user-1', email: 'author@example.com' } },
    error: null,
  });
  const supabase = {
    createAnonClient: jest.fn().mockReturnValue({
      auth: { signInWithPassword },
    }),
    createServiceRoleClient: jest.fn().mockReturnValue({
      auth: { admin: { signOut }, getUser },
    }),
  };
  const config = {
    supabaseUrl: 'https://auth.example.test',
  };
  const service = new AuthService(
    config as never,
    supabase as never,
    repository,
  );

  const request = {
    ip: '192.0.2.10',
    socket: { remoteAddress: '192.0.2.10' },
    headers: { authorization: `Bearer ${accessToken}` },
  } as unknown as Request;

  return {
    service,
    repository: repository as unknown as Record<string, jest.Mock>,
    signInWithPassword,
    signOut,
    getUser,
    request,
  };
}

describe('AuthService business-repository routing', () => {
  it('uses the business repository for test-account lookup and rate limits while retaining Supabase Auth password verification', async () => {
    const { service, repository, signInWithPassword } = createFixture();

    const result = await service.signIn(
      { identifier: 'reviewer_01', password: 'test-password' },
      { ip: '192.0.2.10', headers: {} } as Request,
    );

    expect(repository.consumeLoginAttempt).toHaveBeenCalledTimes(2);
    expect(repository.findTestAccount).toHaveBeenCalledWith(
      'reviewer_01',
      'username',
    );
    expect(signInWithPassword).toHaveBeenCalledWith({
      email: 'author@example.com',
      password: 'test-password',
    });
    expect(repository.recordLoginEvent).toHaveBeenCalledWith(
      'reviewer-1',
      '192.0.2.10',
      null,
    );
    expect(result.session.access_token).toBe('signed-in-token');
  });

  it('fails closed when the login limiter is unavailable', async () => {
    const { service, repository, signInWithPassword } = createFixture();
    repository.consumeLoginAttempt.mockRejectedValue(
      new Error('database down'),
    );

    await expect(
      service.signIn({ identifier: 'reviewer_01', password: 'test-password' }, {
        ip: '192.0.2.10',
        headers: {},
      } as Request),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it('checks session revocation after verifying the JWT with Supabase Auth', async () => {
    const { service, repository, getUser, request } = createFixture();
    repository.isSessionRevoked.mockResolvedValue(true);

    await expect(service.requireUser(request)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(getUser).toHaveBeenCalledWith(accessToken);
    expect(repository.isSessionRevoked).toHaveBeenCalledWith(
      sessionFingerprint(accessToken),
    );
    expect(repository.resolveAppUserForAuth).not.toHaveBeenCalled();
  });

  it('writes the revocation fingerprint before asking Auth Cloud to revoke refresh credentials', async () => {
    const { service, repository, signOut, request } = createFixture();

    await expect(service.signOut(request)).resolves.toEqual({ ok: true });

    expect(repository.revokeSession).toHaveBeenCalledWith(
      sessionFingerprint(accessToken),
    );
    expect(repository.revokeSession.mock.invocationCallOrder[0]).toBeLessThan(
      signOut.mock.invocationCallOrder[0],
    );
  });

  it('does not call Supabase PostgREST for profile changes', async () => {
    const { service, repository, request } = createFixture();
    jest.spyOn(service, 'requireUser').mockResolvedValue({
      id: 'user-1',
      email: 'author@example.com',
      role: 'editor',
      status: 'active',
      displayName: 'Old name',
      avatarUrl: null,
    });

    await service.updateProfile(request, { displayName: 'New name' });

    expect(repository.updateProfile).toHaveBeenCalledWith('user-1', {
      displayName: 'New name',
      avatarUrl: null,
      conversationPreference: null,
    });
  });

  it('resolves (provisioning if needed) the app profile for the Auth identity', async () => {
    const { service, repository, request } = createFixture();

    const user = await service.requireUser(request);

    expect(repository.resolveAppUserForAuth).toHaveBeenCalledWith(
      'user-1',
      'author@example.com',
      false,
      'unknown',
    );
    expect(user.id).toBe('user-1');
  });

  it('reports a database outage as 503 rather than an invalid-user 401', async () => {
    const { service, repository, request } = createFixture();
    repository.resolveAppUserForAuth.mockRejectedValue(
      new Error('database down'),
    );

    await expect(service.requireUser(request)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
