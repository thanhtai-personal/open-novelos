import { buildAdminStoryPayload } from '@server/root/modules/admin/admin-story-payload';

describe('buildAdminStoryPayload', () => {
  it('maps PRD story metadata to database columns', () => {
    expect(
      buildAdminStoryPayload({
        authorName: 'Lạc Tam Sơn',
        canonVersion: 'phan-1-v2',
        copyrightNotice: 'Bản quyền thuộc tác giả.',
        coverUrl: 'https://example.test/cover.jpg',
        description: 'Mô tả dài.',
        freeChapterCount: 12,
        genre: 'Tiên hiệp',
        penName: 'Thiên Đạo',
        seoIntro: 'Giới thiệu SEO.',
        slug: 'demo-story',
        startedAt: '2026-07-14T00:00:00.000Z',
        status: 'serializing',
        summary: 'Mô tả ngắn.',
        title: 'Demo Story',
        totalChapters: 120,
      }),
    ).toEqual({
      author_name: 'Lạc Tam Sơn',
      canon_version: 'phan-1-v2',
      copyright_notice: 'Bản quyền thuộc tác giả.',
      cover_url: 'https://example.test/cover.jpg',
      description: 'Mô tả dài.',
      free_chapter_count: 12,
      genre: 'Tiên hiệp',
      pen_name: 'Thiên Đạo',
      seo_intro: 'Giới thiệu SEO.',
      slug: 'demo-story',
      started_at: '2026-07-14T00:00:00.000Z',
      status: 'serializing',
      summary: 'Mô tả ngắn.',
      title: 'Demo Story',
      total_chapters: 120,
    });
  });
});
