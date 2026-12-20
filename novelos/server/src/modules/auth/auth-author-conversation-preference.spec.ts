import { AuthService } from '@server/root/modules/auth/auth.service';

describe('author conversation account preference', () => {
  it.each([true, false])(
    'stores an explicit %s decision for the authenticated user',
    async (enabled) => {
      const updateProfile = jest.fn().mockResolvedValue(true);
      const service = new AuthService(
        {} as never,
        { createServiceRoleClient: jest.fn() } as never,
        { updateProfile } as never,
      );
      const request = {} as never;
      jest
        .spyOn(service, 'requireUser')
        .mockResolvedValueOnce({
          id: 'author-1',
          email: null,
          role: 'editor',
          status: 'active',
          displayName: null,
          avatarUrl: null,
        })
        .mockResolvedValueOnce({
          id: 'author-1',
          email: null,
          role: 'editor',
          status: 'active',
          displayName: null,
          avatarUrl: null,
          vietnameseAuthorConversationEnabled: enabled,
        });

      const result = await service.updateProfile(request, {
        vietnameseAuthorConversationEnabled: enabled,
      });

      expect(updateProfile).toHaveBeenCalledWith('author-1', {
        displayName: null,
        avatarUrl: null,
        conversationPreference: enabled,
      });
      expect(result.vietnameseAuthorConversationEnabled).toBe(enabled);
    },
  );

  it('scopes MCP changes to the signed-in author id', async () => {
    const setAuthorConversationPreference = jest.fn().mockResolvedValue(true);
    const service = new AuthService(
      {} as never,
      { createServiceRoleClient: jest.fn() } as never,
      { setAuthorConversationPreference } as never,
    );

    await expect(
      service.setAuthorConversationPreference('author-2', false),
    ).resolves.toEqual({ vietnameseAuthorConversationEnabled: false });
    expect(setAuthorConversationPreference).toHaveBeenCalledWith(
      'author-2',
      false,
    );
  });
});
