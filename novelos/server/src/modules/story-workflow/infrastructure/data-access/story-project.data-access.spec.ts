import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';

describe('StoryProjectDataAccess SelfHosted project routing', () => {
  const project = {
    id: 'project-1',
    sync_id: 'sync-1',
    owner_user_id: 'owner-1',
    slug: 'story-one',
    name: 'Story One',
    status: 'ACTIVE',
    active_knowledge_version: 4,
    sync_revision: 8,
  };

  it('resolves a story project by UUID through SelfHosted without querying Supabase', async () => {
    const authRepository = {
      findWorkspaceProjectsByRef: jest.fn().mockResolvedValue([project]),
    };
    const supabase = { createServiceRoleClient: jest.fn() };
    const access = new StoryProjectDataAccess(
      supabase as never,
      { selfhostedProjectsEnabled: true } as never,
      authRepository as never,
    );

    await expect(access.resolve('project-1')).resolves.toMatchObject({
      id: 'project-1',
      owner_user_id: 'owner-1',
      active_knowledge_version: 4,
    });
    expect(authRepository.findWorkspaceProjectsByRef).toHaveBeenCalledWith({
      projectRef: 'project-1',
      ownerlessSlugOnly: true,
      includeSyncId: false,
    });
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('keeps story project lookup owner-scoped for non-admin authors', async () => {
    const authRepository = {
      findWorkspaceProjectsByRef: jest.fn().mockResolvedValue([project]),
    };
    const access = new StoryProjectDataAccess(
      { createServiceRoleClient: jest.fn() } as never,
      { selfhostedProjectsEnabled: true } as never,
      authRepository as never,
    );

    await access.resolveForUser('owner-1', 'story-one', false);
    expect(authRepository.findWorkspaceProjectsByRef).toHaveBeenCalledWith({
      projectRef: 'story-one',
      ownerUserId: 'owner-1',
      includeSyncId: false,
    });
  });

  it('routes idempotency claim, completion, release and knowledge version through SelfHosted', async () => {
    const authRepository = {
      claimProjectIdempotency: jest
        .fn()
        .mockResolvedValue({ claimed: true, response: null }),
      completeProjectIdempotency: jest.fn().mockResolvedValue(undefined),
      releaseProjectIdempotency: jest.fn().mockResolvedValue(undefined),
      issueStoryKnowledgeVersion: jest.fn().mockResolvedValue(5),
    };
    const supabase = { createServiceRoleClient: jest.fn() };
    const access = new StoryProjectDataAccess(
      supabase as never,
      { selfhostedProjectsEnabled: true } as never,
      authRepository as never,
    );

    await expect(
      access.claimIdempotency('project-1', 'key-1', 'draft'),
    ).resolves.toEqual({
      claimed: true,
      response: null,
    });
    await access.completeIdempotency('project-1', 'key-1', { ok: true });
    await access.releaseIdempotency('project-1', 'key-2');
    await expect(
      access.issueKnowledgeVersion('project-1', 'approved'),
    ).resolves.toBe(5);

    expect(authRepository.claimProjectIdempotency).toHaveBeenCalledWith(
      'project-1',
      'key-1',
      'draft',
    );
    expect(authRepository.completeProjectIdempotency).toHaveBeenCalledWith(
      'project-1',
      'key-1',
      { ok: true },
      expect.any(String),
    );
    expect(authRepository.releaseProjectIdempotency).toHaveBeenCalledWith(
      'project-1',
      'key-2',
    );
    expect(authRepository.issueStoryKnowledgeVersion).toHaveBeenCalledWith(
      'project-1',
      'approved',
    );
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });
});
