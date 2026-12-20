import { ForbiddenException } from '@nestjs/common';
import { AdminWorkspaceIdeasService } from '@server/root/modules/admin/admin-workspace-ideas.service';

describe('AdminWorkspaceIdeasService', () => {
  const request = {} as never;

  it('rejects non-admin list requests before reading ideas', async () => {
    const auth = {
      requireUser: jest
        .fn()
        .mockResolvedValue({ id: 'user-1', role: 'editor' }),
    };
    const ideas = { listOwned: jest.fn() };
    const service = new AdminWorkspaceIdeasService(
      auth as never,
      ideas as never,
    );

    await expect(service.list(request, {})).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(ideas.listOwned).not.toHaveBeenCalled();
  });

  it('lists only the signed-in admin author ideas', async () => {
    const auth = {
      requireUser: jest
        .fn()
        .mockResolvedValue({ id: 'admin-1', role: 'admin' }),
    };
    const ideas = { listOwned: jest.fn().mockResolvedValue([]) };
    const service = new AdminWorkspaceIdeasService(
      auth as never,
      ideas as never,
    );

    await service.list(request, { status: 'NEW', type: 'ARC' });

    expect(ideas.listOwned).toHaveBeenCalledWith('admin-1', {
      status: 'NEW',
      type: 'ARC',
      includeArchive: false,
    });
  });

  it('creates a project only from the signed-in admin author idea', async () => {
    const auth = {
      requireUser: jest
        .fn()
        .mockResolvedValue({ id: 'admin-1', role: 'admin' }),
    };
    const ideas = {
      createProjectOwned: jest.fn().mockResolvedValue('project-uuid'),
    };
    const service = new AdminWorkspaceIdeasService(
      auth as never,
      ideas as never,
    );

    await expect(service.createProject(request, 'WIDEA-0007')).resolves.toEqual(
      { id: 'project-uuid' },
    );
    expect(ideas.createProjectOwned).toHaveBeenCalledWith(
      'WIDEA-0007',
      'admin-1',
    );
  });
});
