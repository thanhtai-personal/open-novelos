import { StoriesService } from '@server/root/modules/stories/stories.service';
import { SourceStoriesService } from '@server/root/modules/source-stories/source-stories.service';

type Row = Record<string, unknown>;

function fixture(isPublic = true, role?: string) {
  const chapter = {
    id: 'chapter',
    story_id: 'story',
    chapter_number: 1,
    slug: 'chapter-1',
    title: 'Published',
    content: 'Public text',
    status: 'published',
    access_type: 'free',
    price_credit: 0,
    free_publish_at: null,
  };
  const tables: Record<string, Row[]> = {
    stories: [
      {
        id: 'story',
        slug: 'demo-story',
        status: 'serializing',
        is_public: isPublic,
        free_chapter_count: 1,
      },
    ],
    chapters: [
      chapter,
      ...['draft', 'scheduled', 'archived'].map((status) => ({
        ...chapter,
        id: status,
        slug: status,
        status,
      })),
    ],
    chapter_translations: [],
    chapter_purchases: [],
  };
  const client = {
    from: (table: string) => {
      let rows = tables[table];
      const query = {
        select: () => query,
        eq: (key: string, value: unknown) => {
          rows = rows.filter((row) => row[key] === value);
          return query;
        },
        neq: (key: string, value: unknown) => {
          rows = rows.filter((row) => row[key] !== value);
          return query;
        },
        in: (key: string, values: unknown[]) => {
          rows = rows.filter((row) => values.includes(row[key]));
          return query;
        },
        order: () => query,
        returns: () => Promise.resolve({ data: rows, error: null }),
        maybeSingle: () =>
          Promise.resolve({ data: rows[0] ?? null, error: null }),
        then: (resolve: (value: { data: Row[]; error: null }) => unknown) =>
          Promise.resolve(resolve({ data: rows, error: null })),
      };
      return query;
    },
  };
  const supabase = { createServiceRoleClient: () => client };
  const auth = {
    maybeUser: () => Promise.resolve(role ? { id: 'user', role } : null),
  };
  return {
    stories: new StoriesService(auth as never, supabase as never),
    source: new SourceStoriesService(supabase as never),
    tables,
  };
}

describe('Public publishing boundary', () => {
  it('hides a private parent story from lists, detail, and source endpoints', async () => {
    const { stories, source } = fixture(false);
    expect(await stories.listStories()).toEqual([]);
    await expect(stories.getStory('demo-story')).rejects.toThrow(
      'Story not found',
    );
    await expect(stories.getChapter({} as never, 'chapter-1')).rejects.toThrow(
      'Story not found',
    );
    await expect(source.getStory('demo-story')).rejects.toThrow(
      'Story not found',
    );
    await expect(
      source.getChapter('demo-story', 'chapter'),
    ).rejects.toThrow('Story not found');
  });

  it('lists published chapter summaries only', async () => {
    const { stories } = fixture();
    const rows = await stories.listChapters('demo-story');
    expect(rows.map((row) => row.slug)).toEqual(['chapter-1']);
  });

  it('does not expose unpublished chapter metadata to anonymous visitors', async () => {
    await expect(
      fixture().stories.getChapter({} as never, 'draft'),
    ).rejects.toThrow('Chapter not found');
  });

  it.each(['editor', 'admin'])(
    'preserves documented %s preview bypass',
    async (role) => {
      const result = await fixture(false, role).stories.getChapter(
        {} as never,
        'draft',
      );
      expect(result.content).toBe('Public text');
      expect(result.access.canRead).toBe(true);
    },
  );

  it('keeps paid prose out of anonymous APIs while allowing purchased readers', async () => {
    const { stories, source, tables } = fixture(true, 'reader');
    tables.stories[0].free_chapter_count = 0;
    tables.chapters[0].access_type = 'paid';
    tables.chapters[0].price_credit = 10;
    expect(
      (await stories.getChapter({} as never, 'chapter-1')).content,
    ).toBeNull();
    await expect(
      source.getChapter('demo-story', 'chapter'),
    ).rejects.toThrow('Chapter not found');
    tables.chapter_purchases.push({
      id: 'purchase',
      user_id: 'user',
      chapter_id: 'chapter',
    });
    expect((await stories.getChapter({} as never, 'chapter-1')).content).toBe(
      'Public text',
    );
  });
});
