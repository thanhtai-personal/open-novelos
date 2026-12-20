import { createHash } from 'crypto';

export type DuplicateChapterInput = {
  chapterNumber: number;
  slug: string;
  status?: string;
  title: string;
};

export type DuplicateChapterSource = {
  access_type: string;
  canonical_url: string | null;
  chapter_number: number;
  content: string | null;
  excerpt: string | null;
  id: string;
  meta_description: string | null;
  meta_title: string | null;
  price_credit: number;
  story_id: string;
};

export function buildDuplicatedChapterDraft(
  source: DuplicateChapterSource,
  input: DuplicateChapterInput,
  actorId: string,
  now: string,
) {
  const content = source.content ?? '';
  const contentHash = createHash('sha256').update(content).digest('hex');

  return {
    auditMetadata: {
      sourceChapterId: source.id,
      sourceChapterNumber: source.chapter_number,
    },
    chapter: {
      access_type: source.access_type,
      canonical_url: source.canonical_url,
      chapter_number: input.chapterNumber,
      content,
      content_hash: contentHash,
      edited_by: actorId,
      excerpt: source.excerpt,
      meta_description: source.meta_description,
      meta_title: source.meta_title,
      price_credit: source.price_credit,
      slug: input.slug,
      status: input.status ?? 'draft',
      story_id: source.story_id,
      title: input.title,
      updated_at: now,
      version: 1,
    },
    version: {
      content,
      content_hash: contentHash,
      edit_note: `Duplicated from chapter ${source.chapter_number}`,
      edited_by: actorId,
      version: 1,
    },
  };
}
