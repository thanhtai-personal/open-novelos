import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from '@server/root/modules/auth/auth.service';

function createService(updateUser = jest.fn()) {
  const service = new AuthService(
    { supabaseUrl: 'https://example.supabase.co' } as never,
    {
      createClientWithToken: jest.fn(() => ({
        auth: { updateUser },
      })),
    } as never,
  );

  return { service, updateUser };
}

describe('AuthService.resetPassword', () => {
  it('updates the Supabase user password with the recovery access token', async () => {
    const updateUser = jest.fn().mockResolvedValue({ error: null });
    const { service } = createService(updateUser);

    await expect(
      service.resetPassword(
        { headers: { authorization: 'Bearer recovery-token' } } as never,
        { password: 'new-password-123' },
      ),
    ).resolves.toEqual({ ok: true });

    expect(updateUser).toHaveBeenCalledWith({ password: 'new-password-123' });
  });

  it('rejects invalid or expired recovery sessions', async () => {
    const updateUser = jest
      .fn()
      .mockResolvedValue({ error: { message: 'Invalid session' } });
    const { service } = createService(updateUser);

    await expect(
      service.resetPassword(
        { headers: { authorization: 'Bearer expired-token' } } as never,
        { password: 'new-password-123' },
      ),
    ).rejects.toThrow(UnauthorizedException);
  });
});
