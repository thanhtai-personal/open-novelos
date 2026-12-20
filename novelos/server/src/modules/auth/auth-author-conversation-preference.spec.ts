import { AuthService } from '@server/root/modules/auth/auth.service';

describe('author conversation account preference', () => {
  it.each([true, false])(
    'stores an explicit %s decision for the authenticated user',
    async (enabled) => {
      const eq = jest.fn().mockResolvedValue({ error: null });
      const update = jest.fn().mockReturnValue({ eq });
      const from = jest.fn().mockReturnValue({ update });
      const service = new AuthService(
        {} as never,
        {
          createServiceRoleClient: () => ({ from }),
        } as never,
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

      expect(from).toHaveBeenCalledWith('app_users');
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          vietnamese_author_conversation_enabled: enabled,
        }),
      );
      expect(eq).toHaveBeenCalledWith('id', 'author-1');
      expect(result.vietnameseAuthorConversationEnabled).toBe(enabled);
    },
  );

  it('scopes MCP changes to the signed-in author id', async () => {
    const eq = jest.fn().mockResolvedValue({ error: null });
    const update = jest.fn().mockReturnValue({ eq });
    const service = new AuthService(
      {} as never,
      {
        createServiceRoleClient: () => ({ from: () => ({ update }) }),
      } as never,
    );

    await expect(
      service.setAuthorConversationPreference('author-2', false),
    ).resolves.toEqual({ vietnameseAuthorConversationEnabled: false });
    expect(eq).toHaveBeenCalledWith('id', 'author-2');
  });
});
