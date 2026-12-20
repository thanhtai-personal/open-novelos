import { BadRequestException } from '@nestjs/common';
import { WorkspaceOwnershipService } from '@server/root/modules/workspace-sync/workspace-ownership.service';

function createService(ownerUserId: string | null = 'author-current') {
  const auth = {
    requireAdmin: jest.fn().mockResolvedValue({ id: 'admin-1', role: 'admin' }),
    requireAuthor: jest
      .fn()
      .mockResolvedValue({ id: 'author-current', role: 'editor' }),
  };
  const projects: {
    resolveAccessible: jest.Mock;
    findActiveAuthor: jest.Mock;
    createOwnerTransferRequest: jest.Mock;
    decideOwnerTransferRequest: jest.Mock;
    claimLegacy?: jest.Mock;
  } = {
    resolveAccessible: jest.fn().mockResolvedValue({
      id: 'project-1',
      owner_user_id: ownerUserId,
    }),
    findActiveAuthor: jest.fn().mockResolvedValue({
      id: 'author-next',
      role: 'editor',
      status: 'active',
    }),
    createOwnerTransferRequest: jest.fn().mockResolvedValue(undefined),
    decideOwnerTransferRequest: jest.fn().mockResolvedValue(undefined),
  };
  return {
    service: new WorkspaceOwnershipService(auth as never, projects as never),
    auth,
    projects,
  };
}

describe('WorkspaceOwnershipService consent flow', () => {
  it('records a transfer request for the current author to decide', async () => {
    const { service, projects } = createService();

    await expect(
      service.requestOwnerTransfer({} as never, 'project-1', {
        requestedOwnerUserId: 'author-next',
      }),
    ).resolves.toEqual({ status: 'PENDING', projectId: 'project-1' });

    expect(projects.createOwnerTransferRequest).toHaveBeenCalledWith({
      projectId: 'project-1',
      currentOwnerUserId: 'author-current',
      requestedOwnerUserId: 'author-next',
      requestedByUserId: 'admin-1',
    });
    expect(projects.claimLegacy).toBeUndefined();
  });

  it('does not transfer an ownerless project through the consent flow', async () => {
    const { service, projects } = createService(null);

    await expect(
      service.requestOwnerTransfer({} as never, 'project-1', {
        requestedOwnerUserId: 'author-next',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(projects.createOwnerTransferRequest).not.toHaveBeenCalled();
  });

  it('lets only the authenticated current author decide the request', async () => {
    const { service, auth, projects } = createService();

    await service.decideOwnerTransfer({} as never, 'request-1', {
      decision: 'APPROVE',
    });

    expect(auth.requireAuthor).toHaveBeenCalled();
    expect(projects.decideOwnerTransferRequest).toHaveBeenCalledWith(
      'request-1',
      'author-current',
      'APPROVE',
    );
  });
});
