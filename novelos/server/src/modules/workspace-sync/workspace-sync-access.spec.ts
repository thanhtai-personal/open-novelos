import { ForbiddenException } from '@nestjs/common';
import { WorkspaceSyncService } from '@server/root/modules/workspace-sync/workspace-sync.service';

function createService(role: 'reader' | 'editor' | 'admin') {
  const auth = {
    requireAuthor:
      role === 'reader'
        ? jest
            .fn()
            .mockRejectedValue(new ForbiddenException('Author role required'))
        : jest.fn().mockResolvedValue({
            id: `${role}-user`,
            role,
          }),
    requireAdmin: jest
      .fn()
      .mockResolvedValue({ id: 'admin-user', role: 'admin' }),
  };
  const projects = {
    listAccessible: jest.fn().mockResolvedValue([]),
    resolveAccessible: jest.fn().mockResolvedValue({
      id: 'project-1',
      sync_id: 'd0ad992f-0699-5ca5-8576-82b777d32583',
      owner_user_id: 'owner-user',
      slug: 'project',
      name: 'Project',
      status: 'ACTIVE',
      active_knowledge_version: 1,
      sync_revision: 1,
      created_at: '2026-09-05T00:00:00.000Z',
      updated_at: '2026-09-05T00:00:00.000Z',
    }),
  };
  const records = {
    listDocuments: jest.fn().mockResolvedValue([]),
    listEntities: jest.fn().mockResolvedValue([]),
  };
  const resources = {
    listIdeas: jest.fn().mockResolvedValue([]),
    listMotifs: jest.fn().mockResolvedValue([]),
  };
  const skills = { list: jest.fn().mockResolvedValue([]) };
  const service = new WorkspaceSyncService(
    auth as never,
    projects as never,
    records as never,
    resources as never,
    skills as never,
    {} as never,
  );

  return { service, projects };
}

describe('WorkspaceSyncService project access', () => {
  it('keeps the author project list scoped even for admins', async () => {
    const { service, projects } = createService('admin');

    await service.listCloudProjects({} as never);

    expect(projects.listAccessible).toHaveBeenCalledWith('admin-user', false);
  });

  it('exposes the all-project summary registry only through the admin path', async () => {
    const { service, projects } = createService('admin');

    await service.listAdminCloudProjects({} as never);

    expect(projects.listAccessible).toHaveBeenCalledWith('', true);
  });

  it('keeps editor project listing scoped to its own user id', async () => {
    const { service, projects } = createService('editor');

    await service.listCloudProjects({} as never);

    expect(projects.listAccessible).toHaveBeenCalledWith('editor-user', false);
  });

  it('denies workspace access to reader accounts', async () => {
    const { service, projects } = createService('reader');

    await expect(service.listCloudProjects({} as never)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(projects.listAccessible).not.toHaveBeenCalled();
  });

  it('keeps project snapshot reads owner-scoped for admins', async () => {
    const { service, projects } = createService('admin');

    await service.snapshot({} as never, 'project-1');

    expect(projects.resolveAccessible).toHaveBeenCalledWith(
      'admin-user',
      'project-1',
      false,
    );
  });

  it('keeps regular project operations owner-scoped', async () => {
    const { service, projects } = createService('editor');

    await service.snapshot({} as never, 'project-1');

    expect(projects.resolveAccessible).toHaveBeenCalledWith(
      'editor-user',
      'project-1',
      false,
    );
  });
});
