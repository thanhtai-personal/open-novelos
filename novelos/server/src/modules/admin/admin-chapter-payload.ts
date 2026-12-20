import { createHash } from 'node:crypto';
import type { UpsertChapterDto } from '@server/root/modules/admin/dto/upsert-chapter.dto';
import {
  isAiTranslatedLanguage,
  normalizeChapterLanguage,
} from '@server/root/common/chapter-language';

export function buildAdminChapterPayload(
  dto: UpsertChapterDto,
  actorId: string,
) {
  const contentHash = createHash('sha256').update(dto.content).digest('hex');
  const language = normalizeChapterLanguage(dto.language);

  return {
    chapter: {
      access_type: dto.accessType ?? 'free',
      canonical_url: dto.canonicalUrl ?? null,
      chapter_number: dto.chapterNumber,
      content: dto.content,
      content_hash: contentHash,
      edited_by: actorId,
      excerpt: dto.excerpt ?? null,
      free_publish_at: dto.freePublishAt ?? null,
      has_audio: dto.hasAudio ?? false,
      has_related_extra: dto.hasRelatedExtra ?? false,
      meta_description: dto.metaDescription ?? null,
      meta_title: dto.metaTitle ?? null,
      paid_publish_at: dto.paidPublishAt ?? null,
      price_credit: dto.priceCredit ?? 0,
      slug: dto.slug,
      status: dto.status ?? 'draft',
      story_id: dto.storyId,
      syndication_publish_at: dto.syndicationPublishAt ?? null,
      title: dto.title,
      updated_at: new Date().toISOString(),
    },
    version: {
      content: dto.content,
      content_hash: contentHash,
      edit_note: dto.editNote ?? null,
    },
    translation: {
      content: dto.content,
      content_hash: contentHash,
      edited_by: actorId,
      excerpt: dto.excerpt ?? null,
      is_ai_translated: isAiTranslatedLanguage(language),
      language,
      title: dto.title,
    },
  };
}
