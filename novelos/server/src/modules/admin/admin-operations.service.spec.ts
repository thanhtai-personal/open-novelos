import { AdminOperationsService } from '@server/root/modules/admin/admin-operations.service';

describe('AdminOperationsService.listUsers', () => {
  it('reads profile rows from SelfHosted while keeping wallet data on its current store', async () => {
    const walletQuery = {
      select: jest.fn().mockReturnThis(),
      in: jest.fn().mockReturnThis(),
      returns: jest.fn().mockResolvedValue({ data: [], error: null }),
    };
    const client = { from: jest.fn().mockReturnValue(walletQuery) };
    const authRepository = {
      listAdminUsers: jest.fn().mockResolvedValue({
        rows: [{
          id: 'user-21',
          email: 'writer@example.com',
          username: 'writer',
          is_test_account: false,
          display_name: 'Writer',
          avatar_url: null,
          role: 'editor',
          status: 'active',
          status_reason: null,
          registration_site: 'novelos',
          email_verified_at: null,
          last_login_at: null,
          created_at: '2026-09-01T00:00:00.000Z',
          updated_at: '2026-09-01T00:00:00.000Z',
        }],
        total: 1,
      }),
    };
    const service = new AdminOperationsService(
      { requireAdmin: jest.fn().mockResolvedValue({ id: 'admin-1' }) } as never,
      { createServiceRoleClient: jest.fn().mockReturnValue(client) } as never,
      {} as never,
      { selfhostedAuthDataEnabled: true } as never,
      authRepository as never,
    );

    const result = await service.listUsers({} as never, { page: 1, pageSize: 25 });

    expect(authRepository.listAdminUsers).toHaveBeenCalledWith(1, 25);
    expect(client.from).toHaveBeenCalledWith('wallets');
    expect(client.from).not.toHaveBeenCalledWith('app_users');
    expect(result).toMatchObject({ total: 1, items: [{ id: 'user-21' }] });
  });

  it('returns a counted, bounded page and only loads wallets for that page', async () => {
    const userRows = [
      {
        id: 'user-21',
        email: 'writer@example.com',
        display_name: 'Writer',
        avatar_url: null,
        role: 'editor',
        status: 'active',
        status_reason: null,
        registration_site: 'novelos',
        email_verified_at: null,
        last_login_at: null,
        created_at: '2026-09-01T00:00:00.000Z',
        updated_at: '2026-09-01T00:00:00.000Z',
      },
    ];
    const usersQuery = {
      select: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      range: jest.fn().mockReturnThis(),
      returns: jest
        .fn()
        .mockResolvedValue({ data: userRows, error: null, count: 41 }),
    };
    const walletsQuery = {
      select: jest.fn().mockReturnThis(),
      in: jest.fn().mockReturnThis(),
      returns: jest.fn().mockResolvedValue({
        data: [
          {
            user_id: 'user-21',
            balance: 8,
            locked_balance: 1,
            updated_at: null,
          },
        ],
        error: null,
      }),
    };
    const client = {
      from: jest.fn((table: string) =>
        table === 'app_users' ? usersQuery : walletsQuery,
      ),
    };
    const auth = {
      requireAdmin: jest.fn().mockResolvedValue({ id: 'admin-1' }),
    };
    const supabase = {
      createServiceRoleClient: jest.fn().mockReturnValue(client),
    };
    const service = new AdminOperationsService(
      auth as never,
      supabase as never,
      {} as never,
      { selfhostedAuthDataEnabled: false } as never,
      {} as never,
    );

    const result = await service.listUsers({} as never, {
      page: 3,
      pageSize: 10,
    });

    expect(usersQuery.range).toHaveBeenCalledWith(20, 29);
    expect(walletsQuery.in).toHaveBeenCalledWith('user_id', ['user-21']);
    expect(result).toMatchObject({
      page: 3,
      pageSize: 10,
      total: 41,
      items: [{ id: 'user-21', wallet_balance: 8, wallet_locked_balance: 1 }],
    });
  });
});

describe('AdminOperationsService syndication facade', () => {
  it('delegates syndication operations without changing their arguments', async () => {
    const request = {} as never;
    const dto = { storyId: 'story-1' } as never;
    const syndication = {
      generateSyndicationSchedule: jest
        .fn()
        .mockResolvedValue({ createdCount: 1 }),
      listSyndication: jest.fn().mockResolvedValue([{ id: 'syndication-1' }]),
      listSyndicationProgress: jest
        .fn()
        .mockResolvedValue([{ platform: 'PATREON' }]),
      upsertSyndication: jest.fn().mockResolvedValue({ id: 'syndication-1' }),
      upsertSyndicationProgress: jest
        .fn()
        .mockResolvedValue({ id: 'progress-1' }),
    };
    const service = new AdminOperationsService(
      {} as never,
      {} as never,
      syndication as never,
      { selfhostedAuthDataEnabled: false } as never,
      {} as never,
    );

    await expect(service.listSyndication(request)).resolves.toEqual([
      { id: 'syndication-1' },
    ]);
    await expect(
      service.listSyndicationProgress(request, 'story-1'),
    ).resolves.toEqual([{ platform: 'PATREON' }]);
    await expect(service.upsertSyndication(request, dto)).resolves.toEqual({
      id: 'syndication-1',
    });
    await expect(
      service.upsertSyndicationProgress(request, dto),
    ).resolves.toEqual({
      id: 'progress-1',
    });
    await expect(
      service.generateSyndicationSchedule(request, dto),
    ).resolves.toEqual({
      createdCount: 1,
    });

    expect(syndication.listSyndication).toHaveBeenCalledWith(request);
    expect(syndication.listSyndicationProgress).toHaveBeenCalledWith(
      request,
      'story-1',
    );
    expect(syndication.upsertSyndication).toHaveBeenCalledWith(request, dto);
    expect(syndication.upsertSyndicationProgress).toHaveBeenCalledWith(
      request,
      dto,
    );
    expect(syndication.generateSyndicationSchedule).toHaveBeenCalledWith(
      request,
      dto,
    );
  });
});
