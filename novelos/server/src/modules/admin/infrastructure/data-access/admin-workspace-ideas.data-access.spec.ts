import { ConflictException, NotFoundException } from '@nestjs/common';
import { AdminWorkspaceIdeasDataAccess } from '@server/root/modules/admin/infrastructure/data-access/admin-workspace-ideas.data-access';

function createDataAccess(authRepository: Record<string, jest.Mock>) {
  const supabase = { createServiceRoleClient: jest.fn() };
  const dataAccess = new AdminWorkspaceIdeasDataAccess(
    supabase as never,
    {} as never,
    authRepository as never,
  );
  return { dataAccess, supabase };
}

describe('AdminWorkspaceIdeasDataAccess owner scoping', () => {
  it('promotes an owned idea through the atomic database function', async () => {
    const authRepository = {
      createProjectFromWorkspaceIdea: jest
        .fn()
        .mockResolvedValue('project-uuid'),
    };
    const { dataAccess, supabase } = createDataAccess(authRepository);

    await expect(
      dataAccess.createProjectOwned('WIDEA-0007', 'author-1'),
    ).resolves.toBe('project-uuid');
    expect(authRepository.createProjectFromWorkspaceIdea).toHaveBeenCalledWith(
      7,
      'author-1',
    );
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('reports a project already linked to the idea as a conflict', async () => {
    const authRepository = {
      createProjectFromWorkspaceIdea: jest
        .fn()
        .mockRejectedValue(new Error('WORKSPACE_IDEA_ALREADY_LINKED')),
    };
    const { dataAccess } = createDataAccess(authRepository);

    await expect(
      dataAccess.createProjectOwned('WIDEA-0007', 'author-1'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('resolves the idea creator before an admin creates the Cloud project', async () => {
    const authRepository = {
      findActiveWorkspaceIdeaOwner: jest.fn().mockResolvedValue('author-1'),
      createProjectFromWorkspaceIdea: jest
        .fn()
        .mockResolvedValue('project-uuid'),
    };
    const { dataAccess } = createDataAccess(authRepository);

    await expect(dataAccess.createProjectForIdea('WIDEA-0007')).resolves.toBe(
      'project-uuid',
    );
    expect(authRepository.findActiveWorkspaceIdeaOwner).toHaveBeenCalledWith(7);
    expect(authRepository.createProjectFromWorkspaceIdea).toHaveBeenCalledWith(
      7,
      'author-1',
    );
  });

  it('marks every listed idea with the creator profile for admin review', async () => {
    const ideaRow = {
      id: 7,
      title: 'A story seed',
      status: 'NEW',
      type: 'ARC',
      scope: 'OPEN',
      priority: 'MEDIUM',
      origin: 'WORKSPACE',
      tags: '',
      owner_links: '',
      summary: '',
      story_value: '',
      constraints: '',
      notes: '',
      created_project_ref: null,
      created_by_user_id: 'author-1',
      created_at: '2026-09-14T00:00:00.000Z',
      updated_at: '2026-09-14T00:00:00.000Z',
      is_archived: false,
    };
    const authRepository = {
      listWorkspaceIdeas: jest.fn().mockResolvedValue([ideaRow]),
      listUserProfileSummaries: jest.fn().mockResolvedValue([
        {
          id: 'author-1',
          display_name: 'Nguyễn An',
          email: 'an@example.com',
        },
      ]),
    };
    const { dataAccess, supabase } = createDataAccess(authRepository);

    const rows = await dataAccess.list({ includeArchive: false });

    expect(authRepository.listWorkspaceIdeas).toHaveBeenCalledWith({
      ownerUserId: undefined,
      status: undefined,
      type: undefined,
      includeArchive: false,
    });
    expect(authRepository.listUserProfileSummaries).toHaveBeenCalledWith([
      'author-1',
    ]);
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
    expect(rows[0]).toMatchObject({
      createdByUserId: 'author-1',
      createdByDisplayName: 'Nguyễn An',
      createdByEmail: 'an@example.com',
    });
  });

  it('filters author idea lists by the authenticated creator id', async () => {
    const authRepository = {
      listWorkspaceIdeas: jest.fn().mockResolvedValue([]),
    };
    const { dataAccess } = createDataAccess(authRepository);

    await dataAccess.listOwned('author-1', { includeArchive: false });

    expect(authRepository.listWorkspaceIdeas).toHaveBeenCalledWith({
      ownerUserId: 'author-1',
      status: undefined,
      type: undefined,
      includeArchive: false,
    });
  });

  it('filters updates by both idea id and creator id', async () => {
    const authRepository = {
      updateWorkspaceIdea: jest.fn().mockResolvedValue(null),
    };
    const { dataAccess } = createDataAccess(authRepository);

    await expect(
      dataAccess.updateOwned('WIDEA-0007', { title: 'Edited' }, 'author-1'),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(authRepository.updateWorkspaceIdea).toHaveBeenCalledWith(
      7,
      { title: 'Edited' },
      'author-1',
      'author-1',
    );
  });

  it('filters archive operations by the creator id', async () => {
    const authRepository = {
      updateWorkspaceIdea: jest.fn().mockResolvedValue(null),
    };
    const { dataAccess } = createDataAccess(authRepository);

    await expect(
      dataAccess.archiveOwned('WIDEA-0008', 'author-1'),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(authRepository.updateWorkspaceIdea).toHaveBeenCalledWith(
      8,
      { is_archived: true },
      'author-1',
      'author-1',
    );
  });
});
