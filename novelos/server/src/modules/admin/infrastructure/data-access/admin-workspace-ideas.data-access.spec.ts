import { ConflictException, NotFoundException } from '@nestjs/common';
import { AdminWorkspaceIdeasDataAccess } from '@server/root/modules/admin/infrastructure/data-access/admin-workspace-ideas.data-access';

function createQuery(result: { data: unknown; error: null }) {
  const query: Record<string, jest.Mock> = {};
  for (const method of ['select', 'eq', 'in', 'order', 'limit', 'update']) {
    query[method] = jest.fn(() => query);
  }
  query.returns = jest.fn().mockResolvedValue(result);
  query.maybeSingle = jest.fn().mockResolvedValue(result);
  return query;
}

function createDataAccess(query: Record<string, jest.Mock>) {
  const supabase = {
    createServiceRoleClient: jest.fn().mockReturnValue({
      from: jest.fn().mockReturnValue(query),
    }),
  };
  return new AdminWorkspaceIdeasDataAccess(
    supabase as never,
    { selfhostedAuthDataEnabled: false } as never,
    {} as never,
  );
}

describe('AdminWorkspaceIdeasDataAccess owner scoping', () => {
  it('promotes an owned idea through the atomic database function', async () => {
    const rpc = jest
      .fn()
      .mockResolvedValue({ data: 'project-uuid', error: null });
    const dataAccess = new AdminWorkspaceIdeasDataAccess({
      createServiceRoleClient: jest.fn().mockReturnValue({ rpc }),
    } as never, { selfhostedAuthDataEnabled: false } as never, {} as never);

    await expect(
      dataAccess.createProjectOwned('WIDEA-0007', 'author-1'),
    ).resolves.toBe('project-uuid');
    expect(rpc).toHaveBeenCalledWith('create_project_from_workspace_idea', {
      p_idea_id: 7,
      p_owner_user_id: 'author-1',
    });
  });

  it('reports a project already linked to the idea as a conflict', async () => {
    const rpc = jest.fn().mockResolvedValue({
      data: null,
      error: { message: 'WORKSPACE_IDEA_ALREADY_LINKED' },
    });
    const dataAccess = new AdminWorkspaceIdeasDataAccess({
      createServiceRoleClient: jest.fn().mockReturnValue({ rpc }),
    } as never, { selfhostedAuthDataEnabled: false } as never, {} as never);

    await expect(
      dataAccess.createProjectOwned('WIDEA-0007', 'author-1'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('resolves the idea creator before an admin creates the Cloud project', async () => {
    const ownerQuery = createQuery({
      data: { created_by_user_id: 'author-1' },
      error: null,
    });
    const rpc = jest
      .fn()
      .mockResolvedValue({ data: 'project-uuid', error: null });
    const dataAccess = new AdminWorkspaceIdeasDataAccess({
      createServiceRoleClient: jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue(ownerQuery),
        rpc,
      }),
    } as never, { selfhostedAuthDataEnabled: false } as never, {} as never);

    await expect(dataAccess.createProjectForIdea('WIDEA-0007')).resolves.toBe(
      'project-uuid',
    );
    expect(ownerQuery.eq).toHaveBeenCalledWith('id', 7);
    expect(ownerQuery.eq).toHaveBeenCalledWith('is_archived', false);
    expect(rpc).toHaveBeenCalledWith('create_project_from_workspace_idea', {
      p_idea_id: 7,
      p_owner_user_id: 'author-1',
    });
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
    const ideasQuery = createQuery({ data: [ideaRow], error: null });
    const creatorsQuery = createQuery({
      data: [
        { id: 'author-1', display_name: 'Nguyễn An', email: 'an@example.com' },
      ],
      error: null,
    });
    const supabase = {
      createServiceRoleClient: jest.fn().mockReturnValue({
        from: jest.fn((table: string) =>
          table === 'global_workspace_ideas' ? ideasQuery : creatorsQuery,
        ),
      }),
    };
    const dataAccess = new AdminWorkspaceIdeasDataAccess(supabase as never);

    const rows = await dataAccess.list({ includeArchive: false });

    expect(rows[0]).toMatchObject({
      createdByUserId: 'author-1',
      createdByDisplayName: 'Nguyễn An',
      createdByEmail: 'an@example.com',
    });
  });

  it('filters author idea lists by the authenticated creator id', async () => {
    const query = createQuery({ data: [], error: null });
    const dataAccess = createDataAccess(query);

    await dataAccess.listOwned('author-1', { includeArchive: false });

    expect(query.eq).toHaveBeenCalledWith('created_by_user_id', 'author-1');
  });

  it('filters updates by both idea id and creator id', async () => {
    const query = createQuery({ data: null, error: null });
    const dataAccess = createDataAccess(query);

    await expect(
      dataAccess.updateOwned('WIDEA-0007', { title: 'Edited' }, 'author-1'),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(query.eq).toHaveBeenCalledWith('id', 7);
    expect(query.eq).toHaveBeenCalledWith('created_by_user_id', 'author-1');
  });

  it('filters archive operations by the creator id', async () => {
    const query = createQuery({ data: null, error: null });
    const dataAccess = createDataAccess(query);

    await expect(
      dataAccess.archiveOwned('WIDEA-0008', 'author-1'),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(query.eq).toHaveBeenCalledWith('id', 8);
    expect(query.eq).toHaveBeenCalledWith('created_by_user_id', 'author-1');
  });
});
