import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { ChapterAccess } from '@server/root/modules/stories/types/ChapterAccess.type';
import {
  canPreviewUnpublished,
  isPublicStory,
} from '@server/root/modules/stories/publication-policy';
import {
  DEFAULT_CHAPTER_LANGUAGE,
  isMissingChapterTranslationsTableError,
  type ChapterLanguage,
} from '@server/root/common/chapter-language';
import {
  isFreeChapter,
  localizeChapterFromRows,
  STORY_SELECT,
  toChapterSummary,
  toPublicStory,
  type ChapterRow,
  type ChapterTranslationRow,
  type LocalizedChapterRow,
  type StoryRow,
} from '@server/root/modules/stories/story-reader-projection.util';

@Injectable()
export class StoriesService {
  constructor(
    private readonly authService: AuthService,
    private readonly supabase: SupabaseService,
  ) {}

  async listStories() {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('stories')
      .select(STORY_SELECT)
      .eq('is_public', true)
      .order('updated_at', { ascending: false })
      .returns<StoryRow[]>();
    if (error) throw new NotFoundException(error.message);
    const stories = data ?? [];
    const counts = await this.publicChapterCounts(
      stories.map((story) => story.id),
    );
    return stories.map((story) =>
      toPublicStory(story, counts.get(story.id) ?? 0),
    );
  }

  async getStory(
    slug: string,
    language: ChapterLanguage = DEFAULT_CHAPTER_LANGUAGE,
  ) {
    const story = await this.findStoryBySlug(slug);
    const chapters = await this.listChapterSummaries(
      story.id,
      story.free_chapter_count,
      language,
    );
    return {
      ...toPublicStory(story, chapters.length),
      chapters,
    };
  }

  async listChapters(
    storySlug: string,
    language: ChapterLanguage = DEFAULT_CHAPTER_LANGUAGE,
  ) {
    const story = await this.findStoryBySlug(storySlug);
    return this.listChapterSummaries(
      story.id,
      story.free_chapter_count,
      language,
    );
  }

  async getStoryChapter(
    request: Request,
    storySlug: string,
    chapterSlug: string,
    language: ChapterLanguage = DEFAULT_CHAPTER_LANGUAGE,
  ) {
    const story = await this.findStoryBySlug(storySlug);
    const chapter = await this.getChapter(request, chapterSlug, language);
    if (chapter.storyId !== story.id) {
      throw new NotFoundException('Chapter not found');
    }
    return chapter;
  }

  async getChapter(
    request: Request,
    slug: string,
    language: ChapterLanguage = DEFAULT_CHAPTER_LANGUAGE,
  ) {
    const chapter = await this.findChapterBySlug(slug);
    const user = await this.authService.maybeUser(request);
    const canPreview = canPreviewUnpublished(user?.role);
    if (chapter.status !== 'published' && !canPreview) {
      throw new NotFoundException('Chapter not found');
    }
    const freeChapterCount = await this.findStoryFreeChapterCount(
      chapter.story_id,
      canPreview,
    );
    const localizedChapter = await this.localizeChapter(chapter, language);
    const access = await this.resolveChapterAccess(
      chapter,
      freeChapterCount,
      user?.id,
      user?.role,
    );
    if (!access.canRead) {
      return {
        ...toChapterSummary(localizedChapter, freeChapterCount),
        content: null,
        access,
      };
    }
    return {
      ...toChapterSummary(localizedChapter, freeChapterCount),
      content: localizedChapter.content,
      access,
    };
  }

  async requireReadableChapter(
    request: Request,
    slug: string,
    language: ChapterLanguage = DEFAULT_CHAPTER_LANGUAGE,
  ) {
    const chapter = await this.getChapter(request, slug, language);
    if (!chapter.access.canRead) {
      throw new ForbiddenException('Chapter is locked');
    }
    return chapter;
  }

  private async publicChapterCounts(storyIds: string[]) {
    const counts = new Map<string, number>();
    if (!storyIds.length) return counts;
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapters')
      .select('story_id')
      .in('story_id', storyIds)
      .eq('status', 'published')
      .returns<Array<{ story_id: string }>>();
    if (error) throw new NotFoundException(error.message);
    for (const row of data ?? []) {
      counts.set(row.story_id, (counts.get(row.story_id) ?? 0) + 1);
    }
    return counts;
  }

  private async findStoryBySlug(slug: string): Promise<StoryRow> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('stories')
      .select(STORY_SELECT)
      .eq('slug', slug)
      .maybeSingle<StoryRow>();
    if (error) throw new NotFoundException(error.message);
    if (!data || !isPublicStory(data.is_public)) {
      throw new NotFoundException('Story not found');
    }
    return data;
  }

  private async findChapterBySlug(slug: string): Promise<ChapterRow> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapters')
      .select(
        'id,story_id,chapter_number,title,slug,content,excerpt,status,access_type,price_credit,paid_publish_at,free_publish_at,syndication_publish_at,version,content_hash,published_at,updated_at,meta_title,meta_description,canonical_url',
      )
      .eq('slug', slug)
      .maybeSingle<ChapterRow>();
    if (error) throw new NotFoundException(error.message);
    if (!data) throw new NotFoundException('Chapter not found');
    return data;
  }

  private async findStoryFreeChapterCount(
    storyId: string,
    canPreview: boolean,
  ): Promise<number> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('stories')
      .select('free_chapter_count,is_public')
      .eq('id', storyId)
      .maybeSingle<{ free_chapter_count: number | null; is_public: boolean }>();
    if (error) throw new NotFoundException(error.message);
    if (!data || (!canPreview && !isPublicStory(data.is_public))) {
      throw new NotFoundException('Story not found');
    }
    return data.free_chapter_count ?? 0;
  }

  private async listChapterSummaries(
    storyId: string,
    freeChapterCount: number,
    language: ChapterLanguage,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapters')
      .select(
        'id,story_id,chapter_number,title,slug,excerpt,status,access_type,price_credit,paid_publish_at,free_publish_at,syndication_publish_at,version,content_hash,published_at,updated_at,meta_title,meta_description,canonical_url',
      )
      .eq('story_id', storyId)
      .eq('status', 'published')
      .order('chapter_number', { ascending: true });
    if (error) throw new NotFoundException(error.message);
    const chapters = (data ?? []) as ChapterRow[];
    const translations = await this.listTranslations(
      chapters.map((chapter) => chapter.id),
      language,
    );
    return chapters.map((chapter) =>
      toChapterSummary(
        localizeChapterFromRows(
          chapter,
          translations.get(chapter.id),
          language,
        ),
        freeChapterCount,
      ),
    );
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
    if (error) throw new NotFoundException(error.message);
    const translationsByChapterId = new Map<string, ChapterTranslationRow[]>();
    for (const translation of data ?? []) {
      const translations =
        translationsByChapterId.get(translation.chapter_id) ?? [];
      translations.push(translation);
      translationsByChapterId.set(translation.chapter_id, translations);
    }
    return translationsByChapterId;
  }

  private async localizeChapter(
    chapter: ChapterRow,
    language: ChapterLanguage,
  ): Promise<LocalizedChapterRow> {
    const translations = await this.listTranslations([chapter.id], language);
    return localizeChapterFromRows(
      chapter,
      translations.get(chapter.id),
      language,
    );
  }

  private async resolveChapterAccess(
    chapter: ChapterRow,
    freeChapterCount: number,
    userId: string | undefined,
    role: string | undefined,
  ): Promise<ChapterAccess> {
    if (role === 'admin' || role === 'editor') {
      return { canRead: true, reason: 'admin' };
    }
    if (chapter.status !== 'published') {
      return { canRead: false, reason: 'unpublished' };
    }
    if (isFreeChapter(chapter, freeChapterCount)) {
      return { canRead: true, reason: 'free' };
    }
    if (!userId) return { canRead: false, reason: 'locked' };
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapter_purchases')
      .select('id')
      .eq('user_id', userId)
      .eq('chapter_id', chapter.id)
      .maybeSingle<{ id: string }>();
    if (error) throw new ForbiddenException(error.message);
    return data
      ? { canRead: true, reason: 'purchased' }
      : { canRead: false, reason: 'locked' };
  }
}
