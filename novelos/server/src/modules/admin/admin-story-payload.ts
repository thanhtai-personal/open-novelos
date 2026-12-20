import type { UpsertStoryDto } from '@server/root/modules/admin/dto/upsert-story.dto';

export function buildAdminStoryPayload(dto: UpsertStoryDto) {
  return {
    author_name: dto.authorName,
    canon_version: dto.canonVersion ?? null,
    copyright_notice: dto.copyrightNotice ?? null,
    cover_url: dto.coverUrl ?? null,
    description: dto.description ?? null,
    free_chapter_count: dto.freeChapterCount ?? 0,
    genre: dto.genre ?? null,
    pen_name: dto.penName ?? null,
    seo_intro: dto.seoIntro ?? null,
    slug: dto.slug,
    started_at: dto.startedAt ?? null,
    status: dto.status ?? 'draft',
    summary: dto.summary ?? null,
    title: dto.title,
    total_chapters: dto.totalChapters ?? 0,
  };
}
