import { WalletService } from '@server/root/modules/wallet/wallet.service';

describe('WalletService public story boundary', () => {
  it('allows favorites only for stories explicitly marked public', async () => {
    const storyQuery = {
      select: jest.fn(),
      eq: jest.fn(),
      maybeSingle: jest.fn().mockResolvedValue({
        data: { id: 'story-1' },
        error: null,
      }),
    };
    storyQuery.select.mockReturnValue(storyQuery);
    storyQuery.eq.mockReturnValue(storyQuery);

    const favoriteQuery = {
      upsert: jest.fn().mockResolvedValue({ error: null }),
    };
    const client = {
      from: jest.fn((table: string) =>
        table === 'stories' ? storyQuery : favoriteQuery,
      ),
    };
    const auth = {
      requireUser: jest.fn().mockResolvedValue({ id: 'reader-1' }),
    };
    const supabase = {
      createServiceRoleClient: jest.fn().mockReturnValue(client),
    };
    const service = new WalletService(auth as never, supabase as never);

    await service.favoriteStory({} as never, 'public-story');

    expect(storyQuery.eq).toHaveBeenCalledWith('slug', 'public-story');
    expect(storyQuery.eq).toHaveBeenCalledWith('is_public', true);
    expect(favoriteQuery.upsert).toHaveBeenCalledWith(
      { user_id: 'reader-1', story_id: 'story-1' },
      { onConflict: 'user_id,story_id' },
    );
  });
});
