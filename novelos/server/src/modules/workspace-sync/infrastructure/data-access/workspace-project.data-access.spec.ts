import { WorkspaceProjectDataAccess } from '@server/root/modules/workspace-sync/infrastructure/data-access/workspace-project.data-access';

function createQuery(result: { data: unknown; error: null }) {
  const query: Record<string, jest.Mock> = {};
  for (const method of ['select', 'eq', 'in'])
    query[method] = jest.fn(() => query);
  query.order = jest.fn().mockResolvedValue(result);
  query.returns = jest.fn().mockResolvedValue(result);
  return query;
}

describe('WorkspaceProjectDataAccess SelfHosted profile routing', () => {
  it('loads active authors from SelfHosted when profile routing is enabled', async () => {
    const authRepository = {
      listActiveAuthors: jest.fn().mockResolvedValue([
        { id: 'author-1', email: null, display_name: 'Author', role: 'editor' },
      ]),
    };
    const supabase = { createServiceRoleClient: jest.fn() };
    const dataAccess = new WorkspaceProjectDataAccess(
      supabase as never,
      { selfhostedAuthDataEnabled: true } as never,
      authRepository as never,
    );

    await expect(dataAccess.listActiveAuthors()).resolves.toEqual([
      { id: 'author-1', email: null, display_name: 'Author', role: 'editor' },
    ]);
    expect(authRepository.listActiveAuthors).toHaveBeenCalledTimes(1);
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });
});

describe('WorkspaceProjectDataAccess.listAccessible', () => {
  it('returns the project owner label with the Cloud project inventory', async () => {
    const projectQuery = createQuery({
      data: [
        {
          id: 'project-1',
          sync_id: 'sync-1',
          owner_user_id: 'author-1',
          slug: 'story-one',
          name: 'Story One',
          status: 'ACTIVE',
          active_knowledge_version: 3,
          sync_revision: 8,
          created_at: '2026-09-13T12:00:00.000Z',
          updated_at: '2026-09-14T12:00:00.000Z',
        },
      ],
      error: null,
    });
    const ownerQuery = createQuery({
      data: [
        { id: 'author-1', display_name: 'Nguyễn An', email: 'an@example.com' },
      ],
      error: null,
    });
    const client = {
      from: jest.fn((table: string) =>
        table === 'projects' ? projectQuery : ownerQuery,
      ),
    };
    const dataAccess = new WorkspaceProjectDataAccess({
      createServiceRoleClient: () => client,
    } as never, { selfhostedAuthDataEnabled: false } as never, {} as never);

    const projects = await dataAccess.listAccessible('admin-1', true);

    expect(projects[0]).toMatchObject({
      owner_user_id: 'author-1',
      owner_display_name: 'Nguyễn An',
      owner_email: 'an@example.com',
    });
  });

  it('preserves server-side owner filtering for author lists', async () => {
    const projectQuery = createQuery({ data: [], error: null });
    const client = { from: jest.fn().mockReturnValue(projectQuery) };
    const dataAccess = new WorkspaceProjectDataAccess({
      createServiceRoleClient: () => client,
    } as never, { selfhostedAuthDataEnabled: false } as never, {} as never);

    await dataAccess.listAccessible('author-1', false);

    expect(projectQuery.eq).toHaveBeenCalledWith('owner_user_id', 'author-1');
    expect(client.from).toHaveBeenCalledTimes(1);
  });
});


describe('WorkspaceProjectDataAccess SelfHosted owner transfer routing', () => {
  it('creates, lists and decides owner transfers through SelfHosted when enabled', async () => {
    const authRepository = {
      createWorkspaceOwnerTransferRequest: jest.fn().mockResolvedValue(undefined),
      listWorkspaceOwnerTransferRequests: jest.fn().mockResolvedValue([{ id: 'transfer-1' }]),
      decideWorkspaceOwnerTransferRequest: jest.fn().mockResolvedValue(undefined),
      issueStoryKnowledgeVersion: jest.fn().mockResolvedValue(9),
      listWorkspaceProjects: jest.fn().mockResolvedValue([{ id: 'project-1' }]),
      createWorkspaceProject: jest.fn().mockResolvedValue({ id: 'project-1' }),
      findWorkspaceProjectsByRef: jest.fn().mockResolvedValue([{ id: 'project-1' }]),
      claimLegacyWorkspaceProject: jest.fn().mockResolvedValue({ id: 'project-1' }),
    };
    const supabase = { createServiceRoleClient: jest.fn() };
    const dataAccess = new WorkspaceProjectDataAccess(
      supabase as never,
      { selfhostedProjectsEnabled: true } as never,
      authRepository as never,
    );
    const input = {
      projectId: 'project-1',
      currentOwnerUserId: 'owner-1',
      requestedOwnerUserId: 'owner-2',
      requestedByUserId: 'admin-1',
    };

    await dataAccess.createOwnerTransferRequest(input);
    await expect(dataAccess.listOwnerTransferRequests({
      currentOwnerUserId: 'owner-1',
      pendingOnly: true,
    })).resolves.toEqual([{ id: 'transfer-1' }]);
    await dataAccess.decideOwnerTransferRequest('transfer-1', 'owner-1', 'APPROVE');
    await expect(dataAccess.issueKnowledgeVersion('project-1', 'approved')).resolves.toBe(9);

    expect(authRepository.createWorkspaceOwnerTransferRequest).toHaveBeenCalledWith(input);
    expect(authRepository.listWorkspaceOwnerTransferRequests).toHaveBeenCalledWith({
      currentOwnerUserId: 'owner-1',
      pendingOnly: true,
    });
    expect(authRepository.decideWorkspaceOwnerTransferRequest).toHaveBeenCalledWith(
      'transfer-1',
      'owner-1',
      'APPROVE',
    );
    expect(authRepository.issueStoryKnowledgeVersion).toHaveBeenCalledWith(
      'project-1',
      'approved',
    );
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });
});


  it('routes project list, create, resolve and legacy claim through SelfHosted', async () => {
    const authRepository = {
      listWorkspaceProjects: jest.fn().mockResolvedValue([{ id: 'project-1' }]),
      createWorkspaceProject: jest.fn().mockResolvedValue({ id: 'project-2' }),
      findWorkspaceProjectsByRef: jest.fn().mockResolvedValue([{ id: 'project-1' }]),
      claimLegacyWorkspaceProject: jest.fn().mockResolvedValue({ id: 'legacy-1' }),
    };
    const supabase = { createServiceRoleClient: jest.fn() };
    const dataAccess = new WorkspaceProjectDataAccess(
      supabase as never,
      { selfhostedProjectsEnabled: true } as never,
      authRepository as never,
    );

    await expect(dataAccess.listAccessible('owner-1', false)).resolves.toEqual([{ id: 'project-1' }]);
    await expect(dataAccess.createOwned({
      ownerUserId: 'owner-1',
      name: 'Story',
      slug: 'story',
    })).resolves.toEqual({ id: 'project-2' });
    await expect(dataAccess.resolveAccessible('owner-1', 'story', false)).resolves.toEqual({ id: 'project-1' });
    await expect(dataAccess.claimLegacy('owner-1', 'legacy-story')).resolves.toEqual({ id: 'legacy-1' });

    expect(authRepository.listWorkspaceProjects).toHaveBeenCalledWith('owner-1', false);
    expect(authRepository.createWorkspaceProject).toHaveBeenCalledWith({
      ownerUserId: 'owner-1',
      name: 'Story',
      slug: 'story',
    });
    expect(authRepository.findWorkspaceProjectsByRef).toHaveBeenCalledWith({
      projectRef: 'story',
      ownerUserId: 'owner-1',
    });
    expect(authRepository.claimLegacyWorkspaceProject).toHaveBeenCalledWith('owner-1', 'legacy-story');
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });
