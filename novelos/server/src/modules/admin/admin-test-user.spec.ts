import { AdminUserAccessService } from '@server/root/modules/admin/admin-user-access.service';
import { CreateTestUserDto } from '@server/root/modules/admin/dto/create-test-user.dto';
import { validate } from 'class-validator';

describe('Admin test users', () => {
  it('accepts an eight-character password and rejects seven characters', async () => {
    const dto = Object.assign(new CreateTestUserDto(), {
      username: 'reviewer_1',
      password: '12345678',
    });

    expect(await validate(dto)).toEqual([]);
    dto.password = '1234567';
    expect(
      (await validate(dto)).some((error) => error.property === 'password'),
    ).toBe(true);
  });

  it('creates an email-free test account with full author editor role and no unrelated project grant', async () => {
    const createUser = jest.fn().mockResolvedValue({
      data: { user: { id: 'test-user-id', email: 'qa@example.invalid' } },
      error: null,
    });
    const from = jest.fn();
    const authRepository = {
      findUserByUsername: jest.fn().mockResolvedValue(null),
      bootstrapAppUser: jest.fn().mockResolvedValue({ id: 'test-user-id' }),
      configureTestAccount: jest.fn().mockResolvedValue({
        id: 'test-user-id',
        username: 'reviewer_1',
        role: 'editor',
      }),
      recordAuditLog: jest.fn().mockResolvedValue(undefined),
      deleteAppUser: jest.fn().mockResolvedValue(undefined),
    };
    const service = new AdminUserAccessService(
      {
        requireAdmin: jest.fn().mockResolvedValue({ id: 'admin-id' }),
      } as never,
      {
        createServiceRoleClient: jest
          .fn()
          .mockReturnValue({ auth: { admin: { createUser } }, from }),
      } as never,
      {} as never,
      authRepository as never,
    );

    const result = await service.createTestUser({} as never, {
      username: 'reviewer_1',
      password: 'long-test-password',
    });

    expect(result).toEqual({
      id: 'test-user-id',
      username: 'reviewer_1',
      role: 'editor',
    });
    expect(authRepository.findUserByUsername).toHaveBeenCalledWith(
      'reviewer_1',
    );
    expect(createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email_confirm: true,
        password: 'long-test-password',
        user_metadata: expect.objectContaining({ username: 'reviewer_1' }),
      }),
    );
    expect(createUser.mock.calls[0][0].email).toMatch(
      /^qa-[a-f0-9-]+@novelos\.invalid$/u,
    );
    expect(authRepository.bootstrapAppUser).toHaveBeenCalledWith(
      'test-user-id',
      'qa@example.invalid',
      'novelos',
    );
    expect(authRepository.configureTestAccount).toHaveBeenCalledWith(
      'test-user-id',
      'reviewer_1',
      null,
    );
    expect(authRepository.recordAuditLog).toHaveBeenCalledWith(
      'admin-id',
      'admin.test_user.create',
      'app_user',
      'test-user-id',
      { username: 'reviewer_1' },
    );
    expect(from).not.toHaveBeenCalled();
  });
});
