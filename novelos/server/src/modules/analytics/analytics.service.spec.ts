import { ServiceUnavailableException } from '@nestjs/common';
import { AnalyticsService } from '@server/root/modules/analytics/analytics.service';

const payload = {
  eventName: 'project_opened',
  anonymousId: '730b0971-d092-5996-96f2-6561b4b00ee8',
  sessionId: '86d38c3b-b366-554a-94d9-83b5f882b06d',
  projectId: 'local-project',
  source: 'web',
  route: '/projects/local-project/write',
  properties: { project_source: 'local' },
};

function setup(
  options: {
    enabled?: boolean;
    insertError?: unknown;
    selfhostedAuthDataEnabled?: boolean;
  } = {},
) {
  const insert = jest.fn().mockResolvedValue({
    error: options.insertError ?? null,
  });
  const from = jest.fn().mockReturnValue({ insert });
  const auth = {
    maybeUser: jest.fn().mockResolvedValue({
      id: '8b853528-3fe8-508d-8631-030f22af79de',
    }),
  };
  const config = {
    analyticsEnabled: options.enabled ?? true,
    selfhostedAuthDataEnabled: options.selfhostedAuthDataEnabled ?? false,
  };
  const supabase = {
    createServiceRoleClient: jest.fn().mockReturnValue({ from }),
  };
  const authRepository = {
    countUsersCreatedBetween: jest.fn().mockResolvedValue(9),
  };
  const service = new AnalyticsService(
    auth as never,
    config as never,
    supabase as never,
    authRepository as never,
  );
  return { service, auth, supabase, from, insert, authRepository };
}

describe('AnalyticsService profile source', () => {
  it('counts new users from SelfHosted when Auth profile routing is enabled', async () => {
    const { service, authRepository, supabase } = setup({
      selfhostedAuthDataEnabled: true,
    });
    const range = {
      from: new Date('2026-11-01T00:00:00.000Z'),
      to: new Date('2026-11-08T00:00:00.000Z'),
    };

    await expect(
      (
        service as unknown as {
          countNewUsers: (value: typeof range) => Promise<number>;
        }
      ).countNewUsers(range),
    ).resolves.toBe(9);
    expect(authRepository.countUsersCreatedBetween).toHaveBeenCalledWith(
      range.from,
      range.to,
    );
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });
});

describe('AnalyticsService tracking', () => {
  it('stops before authentication and persistence when the kill switch is off', async () => {
    const { service, auth, supabase } = setup({ enabled: false });

    await expect(service.track({} as never, payload)).resolves.toEqual({
      accepted: false,
      reason: 'ANALYTICS_DISABLED',
    });
    expect(auth.maybeUser).not.toHaveBeenCalled();
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('derives the authenticated user on the server before inserting', async () => {
    const { service, insert } = setup();

    await expect(service.track({} as never, payload)).resolves.toEqual({
      accepted: true,
    });
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        event_name: 'project_opened',
        user_id: '8b853528-3fe8-508d-8631-030f22af79de',
        project_id: 'local-project',
      }),
    );
  });

  it('returns a stable error without exposing database details', async () => {
    const { service } = setup({ insertError: { message: 'database secret' } });

    await expect(service.track({} as never, payload)).rejects.toEqual(
      new ServiceUnavailableException('ANALYTICS_WRITE_FAILED'),
    );
  });
});
