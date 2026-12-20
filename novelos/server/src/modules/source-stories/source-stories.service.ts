import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { SOURCE_STORY_SLUG } from '@server/root/modules/source-stories/source-stories.constants';
import { isPublicStory } from '@server/root/modules/stories/publication-policy';
import type { SourceChapter } from '@server/root/modules/source-stories/types/SourceChapter.type';
import type { SourceChapterSummary } from '@server/root/modules/source-stories/types/SourceChapterSummary.type';
import type { SourceStory } from '@server/root/modules/source-stories/types/SourceStory.type';
import {
  DEFAULT_CHAPTER_LANGUAGE,
  isMissingChapterTranslationsTableError,
  type ChapterLanguage,
} from '@server/root/common/chapter-language';

type StoryRow = {
  free_chapter_count: number;
  id: string;
  is_public: boolean;
};

type ChapterRow = {
  access_type: string;
  chapter_number: number;
  content: string;
  excerpt: string | null;
  free_publish_at: string | null;
  id: string;
  price_credit: number;
  slug: string;
  status: string;
  title: string;
};

type ChapterTranslationRow = {
  chapter_id: string;
  content: string;
  excerpt: string | null;
  is_ai_translated: boolean;
  language: string;
  title: string;
};

type LocalizedChapterRow = ChapterRow & {
  is_ai_translated?: boolean;
  language?: string;
};

function toContent(raw: string): string[] {
  return raw
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

@Injectable()
export class SourceStoriesService {
  constructor(private readonly supabase: SupabaseService) {}

  async getStory(
    storySlug: string,
    language: ChapterLanguage = DEFAULT_CHAPTER_LANGUAGE,
  ): Promise<SourceStory> {
    this.assertStorySlug(storySlug);
    const story = await this.findStory(storySlug);
    const chapters = await this.listChapters(story.id);
    const translations = await this.listTranslations(
      chapters.map((chapter) => chapter.id),
      language,
    );
    return {
      translatedChapters: chapters
        .filter((chapter) => chapter.status === 'published')
        .map((chapter) =>
          this.toSummary(
            this.localizeChapter(
              chapter,
              translations.get(chapter.id),
              language,
            ),
            'translation',
            story.free_chapter_count,
          ),
        ),
    };
  }

  async getChapter(
    storySlug: string,
    chapterId: string,
    language: ChapterLanguage = DEFAULT_CHAPTER_LANGUAGE,
  ): Promise<SourceChapter> {
    this.assertStorySlug(storySlug);
    const story = await this.findStory(storySlug);
    const chapter = await this.findChapter(story.id, chapterId);
    if (chapter.status !== 'published')
      throw new NotFoundException('Chapter not found');
    const translations = await this.listTranslations([chapter.id], language);
    const localizedChapter = this.localizeChapter(
      chapter,
      translations.get(chapter.id),
      language,
    );
    if (!this.isFreeChapter(localizedChapter, story.free_chapter_count))
      throw new NotFoundException('Chapter not found');
    return {
      ...this.toSummary(
        localizedChapter,
        'translation',
        story.free_chapter_count,
      ),
      content: toContent(localizedChapter.content),
    };
  }

  private assertStorySlug(storySlug: string): void {
    if (storySlug !== SOURCE_STORY_SLUG) {
      throw new NotFoundException('Story not found');
    }
  }

  private async findStory(storySlug: string): Promise<StoryRow> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('stories')
      .select('id,free_chapter_count,is_public')
      .eq('slug', storySlug)
      .maybeSingle<StoryRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data || !isPublicStory(data.is_public))
      throw new NotFoundException('Story not found');
    return data;
  }

  private async listChapters(storyId: string): Promise<ChapterRow[]> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapters')
      .select(
        'id,chapter_number,title,slug,content,excerpt,status,access_type,price_credit,free_publish_at',
      )
      .eq('story_id', storyId)
      .eq('status', 'published')
      .order('chapter_number', { ascending: true });
    if (error) throw new BadRequestException(error.message);
    return (data ?? []) as ChapterRow[];
  }

  private async findChapter(
    storyId: string,
    chapterId: string,
  ): Promise<ChapterRow> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapters')
      .select(
        'id,chapter_number,title,slug,content,excerpt,status,access_type,price_credit,free_publish_at',
      )
      .eq('story_id', storyId)
      .eq('id', chapterId)
      .maybeSingle<ChapterRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Chapter not found');
    return data;
  }

  private async listTranslations(
    chapterIds: string[],
    language: ChapterLanguage,
  ): Promise<Map<string, ChapterTranslationRow[]>> {
    if (chapterIds.length === 0) return new Map();

    const languages =
      language === DEFAULT_CHAPTER_LANGUAGE
        ? [DEFAULT_CHAPTER_LANGUAGE]
        : [language, DEFAULT_CHAPTER_LANGUAGE];
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapter_translations')
      .select('chapter_id,language,title,content,excerpt,is_ai_translated')
      .in('chapter_id', chapterIds)
      .in('language', languages)
      .returns<ChapterTranslationRow[]>();
    if (isMissingChapterTranslationsTableError(error)) return new Map();
    if (error) throw new BadRequestException(error.message);

    const translationsByChapterId = new Map<string, ChapterTranslationRow[]>();
    for (const translation of data ?? []) {
      const translations =
        translationsByChapterId.get(translation.chapter_id) ?? [];
      translations.push(translation);
      translationsByChapterId.set(translation.chapter_id, translations);
    }
    return translationsByChapterId;
  }

  private localizeChapter(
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

  private isFreeChapter(
    chapter: ChapterRow,
    freeChapterCount: number,
  ): boolean {
    if (chapter.access_type === 'free') return true;
    if (chapter.chapter_number <= freeChapterCount) return true;
    if (!chapter.free_publish_at) return false;
    return new Date(chapter.free_publish_at).getTime() <= Date.now();
  }

  private toSummary(
    chapter: LocalizedChapterRow,
    edition: 'translation',
    freeChapterCount: number,
  ): SourceChapterSummary {
    return {
      accessType: this.isFreeChapter(chapter, freeChapterCount)
        ? 'free'
        : 'paid',
      edition,
      id: chapter.id,
      isAiTranslated: chapter.is_ai_translated ?? false,
      language: chapter.language ?? DEFAULT_CHAPTER_LANGUAGE,
      number: chapter.chapter_number,
      priceCredit: chapter.price_credit,
      slug: chapter.slug,
      title: chapter.title,
      visibility: 'public',
    };
  }
}
