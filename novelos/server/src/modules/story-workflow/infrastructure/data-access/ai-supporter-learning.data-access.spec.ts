import { AiSupporterLearningDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/ai-supporter-learning.data-access';

describe('AiSupporterLearningDataAccess SelfHosted project routing', () => {
  it('reads the project preference from SelfHosted when project cutover is enabled', async () => {
    const authRepository = {
      getProjectLearningPreference: jest.fn().mockResolvedValue({
        ai_supporter_learning_enabled: false,
        ai_supporter_learning_updated_at: '2026-11-08T00:00:00.000Z',
      }),
    };
    const supabase = { createServiceRoleClient: jest.fn() };
    const access = new AiSupporterLearningDataAccess(
      supabase as never,
      { selfhostedProjectsEnabled: true } as never,
      authRepository as never,
    );

    await expect(access.get('project-1')).resolves.toEqual({
      enabled: false,
      updatedAt: '2026-11-08T00:00:00.000Z',
    });
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });

  it('updates the project preference through SelfHosted', async () => {
    const authRepository = {
      setProjectLearningPreference: jest.fn().mockResolvedValue({
        ai_supporter_learning_enabled: true,
        ai_supporter_learning_updated_at: '2026-11-08T00:00:00.000Z',
      }),
    };
    const supabase = { createServiceRoleClient: jest.fn() };
    const access = new AiSupporterLearningDataAccess(
      supabase as never,
      { selfhostedProjectsEnabled: true } as never,
      authRepository as never,
    );

    await expect(access.set('project-1', true)).resolves.toEqual({
      enabled: true,
      updatedAt: '2026-11-08T00:00:00.000Z',
    });
    expect(authRepository.setProjectLearningPreference).toHaveBeenCalledWith(
      'project-1',
      true,
      expect.any(String),
    );
    expect(supabase.createServiceRoleClient).not.toHaveBeenCalled();
  });
});
