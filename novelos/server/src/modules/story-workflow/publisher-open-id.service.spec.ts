import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { PublisherOpenIdService } from '@server/root/modules/story-workflow/publisher-open-id.service';

const rawToken = 'novelos_gpt_oid_test_secret';
const credential = {
  id: 'd0ad992f-0699-4ca5-8576-82b777d32583',
  user_id: 'fcd857e9-5097-4b89-802e-e23bac131e63',
  project_id: '5f27eb67-8962-42ea-91cf-b424f556ed7e',
  open_id: 'oid_test',
};

function createService(authenticatePublisherCredential: jest.Mock) {
  const supabase = { createServiceRoleClient: jest.fn() };
  const service = new PublisherOpenIdService(
    { getUserById: jest.fn() } as never,
    supabase as never,
    {} as never,
    { authenticatePublisherCredential } as never,
  );
  return { service, supabase };
}

describe('PublisherOpenIdService', () => {
  it('authenticates and records usage atomically through the business repository', async () => {
    const authenticatePublisherCredential = jest
      .fn()
      .mockResolvedValue(credential);
    const { service, supabase } = createService(
      authenticatePublisherCredential,
    );

    await expect(service.authenticate(rawToken)).resolves.toEqual({
      credentialId: credential.id,
      openId: credential.open_id,
      projectId: credential.project_id,
      userId: credential.user_id,
    });
    expect(authenticatePublisherCredential).toHaveBeenCalledWith(
      createHash('sha256').update(rawToken).digest('hex'),
      expect.any(String),
    );
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('rejects missing, expired, revoked, unscoped, or author-revoked credentials uniformly', async () => {
    // The repository query only returns a row for a live, project-scoped
    // credential whose owner still has Author access; every other case is null.
    const authenticatePublisherCredential = jest.fn().mockResolvedValue(null);
    const { service } = createService(authenticatePublisherCredential);

    await expect(service.authenticate(rawToken)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects an empty token without touching credential storage', async () => {
    const authenticatePublisherCredential = jest.fn();
    const { service } = createService(authenticatePublisherCredential);

    await expect(service.authenticate('   ')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(authenticatePublisherCredential).not.toHaveBeenCalled();
  });

  it('fails closed when publisher credential storage is unavailable', async () => {
    const authenticatePublisherCredential = jest
      .fn()
      .mockRejectedValue(new Error('database unavailable'));
    const { service } = createService(authenticatePublisherCredential);

    await expect(service.authenticate(rawToken)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
