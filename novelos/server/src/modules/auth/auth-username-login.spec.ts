import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AuthService } from '@server/root/modules/auth/auth.service';

describe('Reviewer-only password authentication', () => {
  function fixture(
    reviewer: { id: string; email: string } | null,
    signedInId = 'reviewer-id',
  ) {
    const signInWithPassword = jest.fn().mockResolvedValue({
      data: {
        user: {
          id: signedInId,
          email: 'author@example.com',
          email_confirmed_at: '2026-10-19T00:00:00Z',
        },
        session: { access_token: 'test-token' },
      },
      error: null,
    });
    const findTestAccount = jest.fn().mockResolvedValue(reviewer);
    const supabase = {
      createAnonClient: jest
        .fn()
        .mockReturnValue({ auth: { signInWithPassword } }),
      createServiceRoleClient: jest.fn(),
    };
    const service = new AuthService(
      {} as never,
      supabase as never,
      { findTestAccount } as never,
    );
    jest
      .spyOn(service as never, 'consumeLoginLimit' as never)
      .mockResolvedValue(undefined as never);
    jest.spyOn(service as never, 'findAppUser' as never).mockResolvedValue({
      id: signedInId,
      role: 'reader',
      status: 'active',
    } as never);
    jest
      .spyOn(service as never, 'recordLoginEvent' as never)
      .mockResolvedValue(undefined as never);
    return { service, signInWithPassword, findTestAccount };
  }

  it('permits only a provisioned test identity', async () => {
    const { service, signInWithPassword, findTestAccount } = fixture({
      id: 'reviewer-id',
      email: 'author@example.com',
    });
    await service.signIn(
      { identifier: 'Reviewer_01', password: 'test-password' },
      { ip: '127.0.0.1', headers: {} } as never,
    );
    expect(findTestAccount).toHaveBeenCalledWith('reviewer_01', 'username');
    expect(signInWithPassword).toHaveBeenCalledWith({
      email: 'author@example.com',
      password: 'test-password',
    });
  });

  it('denies normal Google users BEFORE trying any password', async () => {
    const { service, signInWithPassword, findTestAccount } = fixture(null);
    await expect(
      service.signIn({ email: 'author@example.com', password: 'anything' }, {
        ip: '127.0.0.1',
      } as never),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(findTestAccount).toHaveBeenCalledWith('author@example.com', 'email');
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it('denies a mismatched Supabase user even when the password matches', async () => {
    const { service } = fixture(
      { id: 'reviewer-id', email: 'author@example.com' },
      'different-user',
    );
    await expect(
      service.signIn({ identifier: 'reviewer_01', password: 'anything' }, {
        ip: '127.0.0.1',
      } as never),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('does not allow self-service registration, email recovery, or profile username changes', async () => {
    const { service } = fixture(null);
    await expect(
      service.signUp(
        { email: 'author@example.com', password: 'any-password' },
        {} as never,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.forgotPassword({ email: 'author@example.com' }, {} as never),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.updateUsername({} as never, 'author_01'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
