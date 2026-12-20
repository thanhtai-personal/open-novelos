import { mapStoryFavorite } from '@server/root/modules/wallet/story-favorite';

describe('mapStoryFavorite', () => {
  it('maps a favorite story row to the library API shape', () => {
    expect(
      mapStoryFavorite({
        created_at: '2026-07-14T08:00:00.000Z',
        id: 'favorite-1',
        story_id: 'story-1',
        story: {
          cover_url: 'https://example.com/cover.png',
          id: 'story-1',
          slug: 'demo-story',
          status: 'serializing',
          title: 'Demo Story',
        },
      }),
    ).toEqual({
      createdAt: '2026-07-14T08:00:00.000Z',
      id: 'favorite-1',
      storyId: 'story-1',
      story: {
        coverUrl: 'https://example.com/cover.png',
        id: 'story-1',
        slug: 'demo-story',
        status: 'serializing',
        title: 'Demo Story',
      },
    });
  });

  it('keeps the favorite record when the joined story is missing', () => {
    expect(
      mapStoryFavorite({
        created_at: '2026-07-14T08:00:00.000Z',
        id: 'favorite-2',
        story_id: 'story-2',
        story: null,
      }).story,
    ).toBeNull();
  });
});
