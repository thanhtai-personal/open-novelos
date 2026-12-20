import {
  DEFAULT_CHAPTER_LANGUAGE,
  type ChapterLanguage,
} from '@server/root/common/chapter-language';

type PublicCharacter = {
  name?: string;
  role?: string;
  description?: string;
  imageUrl?: string;
};

export type StoryRow = {
  id: string;
  title: string;
  slug: string;
  author_name: string;
  pen_name: string | null;
  summary: string | null;
  description: string | null;
  cover_url: string | null;
  hero_url: string | null;
  status: string;
  genre: string | null;
  free_chapter_count: number;
  started_at: string | null;
  copyright_notice: string | null;
  seo_intro: string | null;
  public_world_intro: string | null;
  public_characters: unknown;
  is_public: boolean;
  show_ai_generated_label: boolean;
  ai_usage_percent: number;
  public_published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ChapterRow = {
  id: string;
  story_id: string;
  chapter_number: number;
  title: string;
  slug: string;
  content: string | null;
  excerpt: string | null;
  status: string;
  access_type: string;
  price_credit: number;
  paid_publish_at: string | null;
  free_publish_at: string | null;
  syndication_publish_at: string | null;
  version: number;
  content_hash: string | null;
  published_at: string | null;
  updated_at: string;
  meta_title: string | null;
  meta_description: string | null;
  canonical_url: string | null;
};

export type ChapterTranslationRow = {
  chapter_id: string;
  content: string;
  excerpt: string | null;
  is_ai_translated: boolean;
  language: string;
  title: string;
};

export type LocalizedChapterRow = ChapterRow & {
  is_ai_translated?: boolean;
  language?: string;
};

export const STORY_SELECT =
  'id,title,slug,author_name,pen_name,summary,description,cover_url,hero_url,status,genre,free_chapter_count,started_at,copyright_notice,seo_intro,public_world_intro,public_characters,is_public,show_ai_generated_label,ai_usage_percent,public_published_at,created_at,updated_at';

export function localizeChapterFromRows(
  chapter: ChapterRow,
  translations: ChapterTranslationRow[] | undefined,
  language: ChapterLanguage,
): LocalizedChapterRow {
  const translation =
    translations?.find((candidate) => candidate.language === language) ??
    translations?.find(
      (candidate) => candidate.language === DEFAULT_CHAPTER_LANGUAGE,
    );
  if (!translation) {
    return {
      ...chapter,
      is_ai_translated: false,
      language: DEFAULT_CHAPTER_LANGUAGE,
    };
  }
  return {
    ...chapter,
    content: translation.content,
    excerpt: translation.excerpt,
    is_ai_translated: translation.is_ai_translated,
    language: translation.language,
    title: translation.title,
  };
}

export function isFreeChapter(
  chapter: Omit<ChapterRow, 'content'>,
  freeChapterCount: number,
): boolean {
  if (chapter.access_type === 'free') return true;
  if (chapter.chapter_number <= freeChapterCount) return true;
  if (!chapter.free_publish_at) return false;
  return new Date(chapter.free_publish_at).getTime() <= Date.now();
}

export function toChapterSummary(
  chapter: Omit<LocalizedChapterRow, 'content'>,
  freeChapterCount: number,
) {
  const accessType = isFreeChapter(chapter, freeChapterCount) ? 'free' : 'paid';
  return {
    id: chapter.id,
    isAiTranslated: chapter.is_ai_translated ?? false,
    language: chapter.language ?? DEFAULT_CHAPTER_LANGUAGE,
    storyId: chapter.story_id,
    number: chapter.chapter_number,
    title: chapter.title,
    slug: chapter.slug,
    excerpt: chapter.excerpt,
    status: chapter.status,
    accessType,
    priceCredit: chapter.price_credit,
    paidPublishAt: chapter.paid_publish_at,
    freePublishAt: chapter.free_publish_at,
    syndicationPublishAt: chapter.syndication_publish_at,
    version: chapter.version,
    contentHash: chapter.content_hash,
    publishedAt: chapter.published_at,
    updatedAt: chapter.updated_at,
    metaTitle: chapter.meta_title,
    metaDescription: chapter.meta_description,
    canonicalUrl: chapter.canonical_url,
  };
}

export function toPublicStory(story: StoryRow, publicChapterCount: number) {
  const publicCharacters = Array.isArray(story.public_characters)
    ? (story.public_characters as PublicCharacter[])
    : [];
  return {
    id: story.id,
    title: story.title,
    slug: story.slug,
    authorName: story.author_name,
    penName: story.pen_name,
    summary: story.summary,
    description: story.description,
    coverUrl: story.cover_url,
    heroUrl: story.hero_url,
    status: story.status,
    genre: story.genre,
    publicChapterCount,
    freeChapterCount: story.free_chapter_count,
    startedAt: story.started_at,
    copyrightNotice: story.copyright_notice,
    seoIntro: story.seo_intro,
    publicWorldIntro: story.public_world_intro,
    publicCharacters,
    showAiGeneratedLabel: story.show_ai_generated_label,
    aiUsagePercent: story.ai_usage_percent,
    publishedAt: story.public_published_at,
    createdAt: story.created_at,
    updatedAt: story.updated_at,
  };
}
