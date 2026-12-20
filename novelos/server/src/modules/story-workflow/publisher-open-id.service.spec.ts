import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PublisherOpenIdService } from '@server/root/modules/story-workflow/publisher-open-id.service';

const rawToken = 'novelos_gpt_oid_test_secret';
const credential = {
  id: 'd0ad992f-0699-5ca5-8576-82b777d32583',
  user_id: 'fcd857e9-5097-5b89-802e-e23bac131e63',
  project_id: '5f27eb67-8962-52ea-91cf-b424f556ed7e',
  open_id: 'oid_test',
  expires_at: '2099-01-01T00:00:00.000Z',
  revoked_at: null,
};

describe('PublisherOpenIdService', () => {
  it('authenticates a live project-scoped Open ID token and records usage', async () => {
    const lookup = credentialLookup({ data: credential, error: null });
    const usage = usageUpdate({ data: { id: credential.id }, error: null });
    const client = {
      from: jest.fn().mockReturnValueOnce(lookup).mockReturnValueOnce(usage),
    };
    const auth = {
      getUserById: jest.fn().mockResolvedValue({
        id: credential.user_id,
        role: 'editor',
        status: 'active',
      }),
    };
    const service = new PublisherOpenIdService(
      auth as never,
      { createServiceRoleClient: () => client } as never,
      { selfhostedProjectsEnabled: false } as never,
      {} as never,
    );

    const principal = await service.authenticate(rawToken);

    expect(lookup.eq).toHaveBeenCalledWith(
      'token_hash',
      createHash('sha256').update(rawToken).digest('hex'),
    );
    expect(auth.getUserById).toHaveBeenCalledWith(credential.user_id);
    expect(usage.update).toHaveBeenCalledWith({
      last_used_at: expect.any(String),
    });
    expect(principal).toEqual({
      credentialId: credential.id,
      openId: credential.open_id,
      projectId: credential.project_id,
      userId: credential.user_id,
    });
  });

  it('rejects missing, expired, revoked, or unscoped credentials uniformly', async () => {
    const lookup = credentialLookup({ data: null, error: null });
    const client = { from: jest.fn().mockReturnValue(lookup) };
    const service = new PublisherOpenIdService(
      { getUserById: jest.fn() } as never,
      { createServiceRoleClient: () => client } as never,
      { selfhostedProjectsEnabled: false } as never,
      {} as never,
    );

    await expect(service.authenticate(rawToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a credential whose user no longer has Author access', async () => {
    const lookup = credentialLookup({ data: credential, error: null });
    const client = { from: jest.fn().mockReturnValue(lookup) };
    const service = new PublisherOpenIdService(
      {
        getUserById: jest.fn().mockResolvedValue({
          id: credential.user_id,
          role: 'reader',
          status: 'active',
        }),
      } as never,
      { createServiceRoleClient: () => client } as never,
      { selfhostedProjectsEnabled: false } as never,
      {} as never,
    );

    await expect(service.authenticate(rawToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('fails closed when credential storage cannot be read', async () => {
    const lookup = credentialLookup({
      data: null,
      error: { code: 'XX000', message: 'storage unavailable' },
    });
    const client = { from: jest.fn().mockReturnValue(lookup) };
    const service = new PublisherOpenIdService(
      { getUserById: jest.fn() } as never,
      { createServiceRoleClient: () => client } as never,
      { selfhostedProjectsEnabled: false } as never,
      {} as never,
    );

    await expect(service.authenticate(rawToken)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('fails closed if usage cannot be recorded after authentication', async () => {
    const lookup = credentialLookup({ data: credential, error: null });
    const usage = usageUpdate({
      data: null,
      error: { code: 'XX000', message: 'update failed' },
    });
    const client = {
      from: jest.fn().mockReturnValueOnce(lookup).mockReturnValueOnce(usage),
    };
    const service = new PublisherOpenIdService(
      {
        getUserById: jest.fn().mockResolvedValue({
          id: credential.user_id,
          role: 'editor',
          status: 'active',
        }),
      } as never,
      { createServiceRoleClient: () => client } as never,
      { selfhostedProjectsEnabled: false } as never,
      {} as never,
    );

    await expect(service.authenticate(rawToken)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('authenticates and records usage atomically through SelfHosted when enabled', async () => {
    const authRepository = {
      authenticatePublisherCredential: jest.fn().mockResolvedValue({
        id: credential.id,
        user_id: credential.user_id,
        project_id: credential.project_id,
        open_id: credential.open_id,
      }),
    };
    const supabase = { createServiceRoleClient: jest.fn() };
    const service = new PublisherOpenIdService(
      { getUserById: jest.fn() } as never,
      supabase as never,
      { selfhostedProjectsEnabled: true } as never,
      authRepository as never,
    );

    await expect(service.authenticate(rawToken)).resolves.toEqual({
      credentialId: credential.id,
      openId: credential.open_id,
      projectId: credential.project_id,
      userId: credential.user_id,
    });
    expect(authRepository.authenticatePublisherCredential).toHaveBeenCalledWith(
      createHash('sha256').update(rawToken).digest('hex'),
      expect.any(String),
    );
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('fails closed when SelfHosted publisher credential storage is unavailable', async () => {
    const authRepository = {
      authenticatePublisherCredential: jest.fn().mockRejectedValue(new Error('database unavailable')),
    };
    const service = new PublisherOpenIdService(
      { getUserById: jest.fn() } as never,
      { createServiceRoleClient: jest.fn() } as never,
      { selfhostedProjectsEnabled: true } as never,
      authRepository as never,
    );

    await expect(service.authenticate(rawToken)).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

});

function credentialLookup(result: {
  data: typeof credential | null;
  error: { code: string; message: string } | null;
}) {
  const query = {
    select: jest.fn(),
    eq: jest.fn(),
    is: jest.fn(),
    gt: jest.fn(),
    maybeSingle: jest.fn().mockResolvedValue(result),
  };
  query.select.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.is.mockReturnValue(query);
  query.gt.mockReturnValue(query);
  return query;
}

function usageUpdate(result: {
  data: { id: string } | null;
  error: { code: string; message: string } | null;
}) {
  const query = {
    update: jest.fn(),
    eq: jest.fn(),
    is: jest.fn(),
    gt: jest.fn(),
    select: jest.fn(),
    maybeSingle: jest.fn().mockResolvedValue(result),
  };
  query.update.mockReturnValue(query);
  query.eq.mockReturnValue(query);
  query.is.mockReturnValue(query);
  query.gt.mockReturnValue(query);
  query.select.mockReturnValue(query);
  return query;
}
