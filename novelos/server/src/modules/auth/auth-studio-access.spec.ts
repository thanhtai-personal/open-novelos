import { ForbiddenException } from '@nestjs/common';
import { AuthService } from '@server/root/modules/auth/auth.service';

describe('AuthService Studio access', () => {
  it.each(['editor', 'admin'] as const)(
    'allows %s accounts to use author services',
    async (role) => {
      const { service } = createService();
      jest.spyOn(service, 'requireUser').mockResolvedValue({
        id: `${role}-user`,
        email: `${role}@example.com`,
        role,
        status: 'active',
        displayName: null,
        avatarUrl: null,
      });

      await expect(service.requireAuthor({} as never)).resolves.toMatchObject({
        id: `${role}-user`,
        role,
      });
      await expect(
        service.requireStudioUser({} as never),
      ).resolves.toMatchObject({
        id: `${role}-user`,
        role,
      });
    },
  );

  it('denies a reader without creating an author access request', async () => {
    const { service, requestAuthorAccess } = createService();
    jest.spyOn(service, 'requireUser').mockResolvedValue({
      id: 'reader-user',
      email: 'reader@example.com',
      role: 'reader',
      status: 'active',
      displayName: null,
      avatarUrl: null,
    });

    await expect(service.requireStudioUser({} as never)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(requestAuthorAccess).not.toHaveBeenCalled();
  });

  it('creates one pending author request when a reader explicitly requests access', async () => {
    const { service, requestAuthorAccess } = createService();
    jest.spyOn(service, 'requireUser').mockResolvedValue({
      id: 'reader-user',
      email: 'reader@example.com',
      role: 'reader',
      status: 'active',
      displayName: null,
      avatarUrl: null,
    });

    await expect(service.requestAuthorAccess({} as never)).resolves.toEqual({
      status: 'PENDING',
    });
    expect(requestAuthorAccess).toHaveBeenCalledTimes(1);
    expect(requestAuthorAccess).toHaveBeenCalledWith('reader-user');
  });
});

function createService() {
  const requestAuthorAccess = jest.fn().mockResolvedValue(undefined);
  return {
    requestAuthorAccess,
    service: new AuthService(
      {} as never,
      { createServiceRoleClient: jest.fn() } as never,
      { requestAuthorAccess } as never,
    ),
  };
}
