import { StoryResourceCandidatesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resource-candidates.data-access';

describe('StoryResourceCandidatesDataAccess reference-only styles', () => {
  it('excludes reference-only styles from automatic writing candidates', async () => {
    const project = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: { owner_user_id: 'author-1' },
        error: null,
      }),
    };
    const style = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      or: jest.fn().mockReturnThis(),
      not: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockResolvedValue({ data: [], error: null }),
    };
    const from = jest.fn((table: string) => {
      if (table === 'projects') return project;
      if (table === 'story_styles') return style;
      throw new Error(`Unexpected table ${table}`);
    });
    const dataAccess = new StoryResourceCandidatesDataAccess({
      createServiceRoleClient: () => ({ from }),
    } as never, { selfhostedProjectsEnabled: false } as never, {} as never);

    const result = await dataAccess.styles('project-1', {});

    expect(result).toEqual([]);
    expect(style.not).toHaveBeenCalledWith(
      'avoid_contexts',
      'cs',
      '{AUTOMATIC_APPLICATION}',
    );
  });
});


describe('StoryResourceCandidatesDataAccess SelfHosted project owner lookup', () => {
  it('uses SelfHosted project ownership when project cutover is enabled', async () => {
    const style = {
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      is: jest.fn().mockReturnThis(),
      or: jest.fn().mockReturnThis(),
      not: jest.fn().mockReturnThis(),
      order: jest.fn().mockReturnThis(),
      limit: jest.fn().mockResolvedValue({ data: [], error: null }),
    };
    const supabase = {
      createServiceRoleClient: jest.fn().mockReturnValue({
        from: jest.fn((table: string) => {
          if (table === 'story_styles') return style;
          throw new Error(`Unexpected table ${table}`);
        }),
      }),
    };
    const authRepository = {
      getProjectOwner: jest.fn().mockResolvedValue({
        id: 'project-1',
        owner_user_id: 'author-1',
        slug: 'story',
        name: 'Story',
      }),
    };
    const access = new StoryResourceCandidatesDataAccess(
      supabase as never,
      { selfhostedProjectsEnabled: true } as never,
      authRepository as never,
    );

    await expect(access.styles('project-1', {})).resolves.toEqual([]);
    expect(authRepository.getProjectOwner).toHaveBeenCalledWith('project-1');
    expect(supabase.createServiceRoleClient).toHaveBeenCalledTimes(1);
    expect(style.or).toHaveBeenCalled();
  });
});
