export type StoryFavoriteRow = {
  created_at: string;
  id: string;
  story: {
    cover_url: string | null;
    id: string;
    slug: string;
    status: string;
    title: string;
  } | null;
  story_id: string;
};

export function mapStoryFavorite(row: StoryFavoriteRow) {
  return {
    createdAt: row.created_at,
    id: row.id,
    story: row.story
      ? {
          coverUrl: row.story.cover_url,
          id: row.story.id,
          slug: row.story.slug,
          status: row.story.status,
          title: row.story.title,
        }
      : null,
    storyId: row.story_id,
  };
}
