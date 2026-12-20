import { ForbiddenException } from '@nestjs/common';
import { ApiRoleGuard } from '@server/root/common/guards/api-role.guard';

function context() {
  return {
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
    switchToHttp: () => ({ getRequest: () => ({ headers: {} }) }),
  } as never;
}

function token(claims: Record<string, unknown>): string {
  return `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`;
}

function contextWithBearer(accessToken: string) {
  return {
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
    switchToHttp: () => ({
      getRequest: () => ({
        headers: { authorization: `Bearer ${accessToken}` },
      }),
    }),
  } as never;
}

function createGuard(
  reflector: { getAllAndOverride: jest.Mock },
  auth: { requireUser: jest.Mock },
  adminGptKeys = { authenticate: jest.fn() },
) {
  return new ApiRoleGuard(
    reflector as never,
    auth as never,
    { supabaseUrl: null } as never,
    adminGptKeys as never,
  );
}

describe('ApiRoleGuard', () => {
  it('allows explicitly public endpoints without authenticating', async () => {
    const auth = { requireUser: jest.fn() };
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValueOnce(true),
    };
    const guard = createGuard(reflector, auth);

    await expect(guard.canActivate(context())).resolves.toBe(true);
    expect(auth.requireUser).not.toHaveBeenCalled();
  });

  it('requires authentication when an endpoint has no explicit role metadata', async () => {
    const auth = {
      requireUser: jest.fn().mockResolvedValue({ role: 'reader' }),
    };
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue(false) };
    const guard = createGuard(reflector, auth);

    await expect(guard.canActivate(context())).resolves.toBe(true);
    expect(auth.requireUser).toHaveBeenCalledTimes(1);
  });

  it('rejects authenticated users outside the endpoint role set', async () => {
    const auth = {
      requireUser: jest.fn().mockResolvedValue({ role: 'reader' }),
    };
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockReturnValueOnce(false)
        .mockReturnValueOnce(['editor', 'admin']),
    };
    const guard = createGuard(reflector, auth);

    await expect(guard.canActivate(context())).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('allows an admin to access an author endpoint', async () => {
    const auth = {
      requireUser: jest.fn().mockResolvedValue({ role: 'admin' }),
    };
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockReturnValueOnce(false)
        .mockReturnValueOnce(['editor'])
        .mockReturnValueOnce(false),
    };
    const guard = createGuard(reflector, auth);

    await expect(guard.canActivate(context())).resolves.toBe(true);
  });

  it('does not allow an author to access an admin endpoint', async () => {
    const auth = {
      requireUser: jest.fn().mockResolvedValue({ role: 'editor' }),
    };
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockReturnValueOnce(false)
        .mockReturnValueOnce(['admin']),
    };
    const guard = createGuard(reflector, auth);

    await expect(guard.canActivate(context())).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('rejects third-party OAuth client tokens on regular NovelOS APIs', async () => {
    const auth = {
      requireUser: jest.fn().mockResolvedValue({ role: 'editor' }),
    };
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue(false) };
    const guard = createGuard(reflector, auth);

    await expect(
      guard.canActivate(
        contextWithBearer(token({ client_id: 'third-party-client' })),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(auth.requireUser).not.toHaveBeenCalled();
  });

  it('keeps normal NovelOS browser sessions valid on regular APIs', async () => {
    const auth = {
      requireUser: jest.fn().mockResolvedValue({ role: 'editor' }),
    };
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue(false) };
    const guard = createGuard(reflector, auth);

    await expect(
      guard.canActivate(contextWithBearer(token({ sub: 'author-id' }))),
    ).resolves.toBe(true);
    expect(auth.requireUser).toHaveBeenCalledTimes(1);
  });

  it('denies protected implementation material to Admin GPT credentials', async () => {
    const admin = { id: 'admin-id', role: 'admin' };
    const auth = { requireUser: jest.fn().mockResolvedValue(admin) };
    const reflector = {
      getAllAndOverride: jest
        .fn()
        .mockReturnValueOnce(false)
        .mockReturnValueOnce(['admin'])
        .mockReturnValueOnce(true),
    };
    const adminGptKeys = { authenticate: jest.fn().mockResolvedValue(admin) };
    const guard = createGuard(reflector, auth, adminGptKeys);

    await expect(
      guard.canActivate(contextWithBearer('novelos_admin_gpt_secret')),
    ).rejects.toMatchObject({
      response: { code: 'ADMIN_GPT_PROTECTED_INTERNALS_FORBIDDEN' },
    });
    expect(adminGptKeys.authenticate).toHaveBeenCalledWith(
      'novelos_admin_gpt_secret',
    );
  });
});
