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
    const { service, insert } = createService();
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
    expect(insert).not.toHaveBeenCalled();
  });

  it('creates one pending author request when a reader explicitly requests access', async () => {
    const { service, insert } = createService();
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
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledWith({
      user_id: 'reader-user',
      requested_role: 'editor',
      status: 'PENDING',
    });
  });
});

function createService() {
  const insert = jest.fn().mockResolvedValue({ error: null });
  const client = {
    from: jest.fn().mockReturnValue({ insert }),
  };
  return {
    insert,
    service: new AuthService(
      {} as never,
      { createServiceRoleClient: () => client } as never,
    ),
  };
}
