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
    expect((await validate(dto)).some((error) => error.property === 'password')).toBe(true);
  });

  it('creates an email-free test account with full author editor role and no unrelated project grant', async () => {
    const createUser = jest.fn().mockResolvedValue({ data: { user: { id: 'test-user-id' } }, error: null });
    const userLookup = { maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }) };
    const updateResult = { maybeSingle: jest.fn().mockResolvedValue({ data: { id: 'test-user-id', username: 'reviewer_1', role: 'editor' }, error: null }) };
    const from = jest.fn((table: string) => {
      if (table === 'audit_logs') return { insert: jest.fn().mockResolvedValue({ error: null }) };
      return {
        select: jest.fn().mockReturnValue({ eq: jest.fn().mockReturnValue(userLookup) }),
        update: jest.fn().mockReturnValue({ eq: jest.fn().mockReturnValue({ select: jest.fn().mockReturnValue(updateResult) }) }),
      };
    });
    const service = new AdminUserAccessService(
      { requireAdmin: jest.fn().mockResolvedValue({ id: 'admin-id' }) } as never,
      { createServiceRoleClient: jest.fn().mockReturnValue({ auth: { admin: { createUser } }, from }) } as never,
      { selfhostedAuthDataEnabled: false } as never,
      {} as never,
    );

    await service.createTestUser({} as never, { username: 'reviewer_1', password: 'long-test-password' });

    expect(createUser).toHaveBeenCalledWith(expect.objectContaining({
      email_confirm: true,
      password: 'long-test-password',
      user_metadata: expect.objectContaining({ username: 'reviewer_1' }),
    }));
    expect(createUser.mock.calls[0][0].email).toMatch(/^qa-[a-f0-9-]+@novelos\.invalid$/u);
    expect(from).not.toHaveBeenCalledWith('project_members');
    expect(updateResult.maybeSingle).toHaveBeenCalled();
  });

});
