import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request } from 'express';
import { isMissingChapterTranslationsTableError } from '@server/root/common/chapter-language';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { AuthService } from '@server/root/modules/auth/auth.service';

type AdminGptListQuery = {
  page: number;
  pageSize: number;
};

type ChapterListRow = {
  access_type: string;
  chapter_number: number;
  free_publish_at: string | null;
  id: string;
  paid_publish_at: string | null;
  published_at: string | null;
  slug: string;
  status: string;
  story_id: string;
  syndication_publish_at: string | null;
  title: string;
  updated_at: string;
  version: number | null;
};

type ChapterTranslationSummaryRow = {
  chapter_id: string;
  excerpt: string | null;
  is_ai_translated: boolean;
  language: string;
  title: string;
  updated_at: string | null;
};

type ChapterTranslationDetailRow = ChapterTranslationSummaryRow & {
  content: string;
};

type ChapterDetailRow = ChapterListRow & {
  canonical_url: string | null;
  content: string;
  content_hash: string | null;
  excerpt: string | null;
  meta_description: string | null;
  meta_title: string | null;
  price_credit: number | null;
};

@Injectable()
export class AdminGptReadService {
  constructor(
    private readonly authService: AuthService,
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async listStories(request: Request, payload: Record<string, unknown>) {
    await this.authService.requireAdmin(request);
    const { page, pageSize } = this.pagination(payload);
    const from = (page - 1) * pageSize;
    const client = this.supabase.createServiceRoleClient();
    let query = client
      .from('stories')
      .select(
        'id,title,slug,author_name,pen_name,status,genre,total_chapters,free_chapter_count,started_at,canon_version,cover_url,created_at,updated_at',
        { count: 'exact' },
      );

    const status = this.optionalString(payload.status, 'status');
    if (status) query = query.eq('status', status);

    const { data, error, count } = await query
      .order('updated_at', { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw new BadRequestException(error.message);

    const items = data ?? [];
    return { items, page, pageSize, total: count ?? items.length };
  }

  async listChapters(request: Request, payload: Record<string, unknown>) {
    await this.authService.requireAdmin(request);
    const { page, pageSize } = this.pagination(payload);
    const from = (page - 1) * pageSize;
    const client = this.supabase.createServiceRoleClient();
    let query = client
      .from('chapters')
      .select(
        'id,story_id,chapter_number,title,slug,status,access_type,paid_publish_at,free_publish_at,syndication_publish_at,version,published_at,updated_at',
        { count: 'exact' },
      );

    const storyId = this.optionalString(payload.storyId, 'storyId');
    const status = this.optionalString(payload.status, 'status');
    if (storyId) query = query.eq('story_id', storyId);
    if (status) query = query.eq('status', status);

    const sortBy = this.enumString(
      payload.sortBy,
      ['chapterNumber', 'updatedAt'] as const,
      'updatedAt',
      'sortBy',
    );
    const sortOrder = this.enumString(
      payload.sortOrder,
      ['asc', 'desc'] as const,
      'desc',
      'sortOrder',
    );
    const sortColumn =
      sortBy === 'chapterNumber' ? 'chapter_number' : 'updated_at';

    const { data, error, count } = await query
      .order(sortColumn, { ascending: sortOrder === 'asc' })
      .range(from, from + pageSize - 1)
      .returns<ChapterListRow[]>();
    if (error) throw new BadRequestException(error.message);

    const chapters = data ?? [];
    const translationLanguages = await this.translationLanguages(
      client,
      chapters.map((chapter) => chapter.id),
    );
    const items = chapters.map((chapter) => ({
      ...chapter,
      translationLanguages: translationLanguages.get(chapter.id) ?? [],
    }));

    return { items, page, pageSize, total: count ?? items.length };
  }

  async getChapter(
    request: Request,
    chapterId: string,
    payload: Record<string, unknown>,
  ) {
    await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data: chapter, error } = await client
      .from('chapters')
      .select(
        'id,story_id,chapter_number,title,slug,content,excerpt,status,access_type,price_credit,paid_publish_at,free_publish_at,syndication_publish_at,version,content_hash,published_at,updated_at,meta_title,meta_description,canonical_url',
      )
      .eq('id', chapterId)
      .maybeSingle<ChapterDetailRow>();
    if (error) throw new BadRequestException(error.message);
    if (!chapter) throw new NotFoundException('Chapter not found');

    const { data: translations, error: translationError } = await client
      .from('chapter_translations')
      .select('chapter_id,language,title,excerpt,is_ai_translated,updated_at')
      .eq('chapter_id', chapterId)
      .returns<ChapterTranslationSummaryRow[]>();
    if (
      translationError &&
      !isMissingChapterTranslationsTableError(translationError)
    ) {
      throw new BadRequestException(translationError.message);
    }

    const language = this.optionalString(payload.language, 'language');
    if (!language || isMissingChapterTranslationsTableError(translationError)) {
      return {
        ...chapter,
        translations: translations ?? [],
      };
    }

    const { data: selectedTranslation, error: selectedTranslationError } =
      await client
        .from('chapter_translations')
        .select(
          'chapter_id,language,title,content,excerpt,is_ai_translated,updated_at',
        )
        .eq('chapter_id', chapterId)
        .eq('language', language)
        .maybeSingle<ChapterTranslationDetailRow>();
    if (selectedTranslationError) {
      throw new BadRequestException(selectedTranslationError.message);
    }

    return {
      ...chapter,
      translations: translations ?? [],
      selectedTranslation: selectedTranslation ?? null,
    };
  }

  async listPayments(request: Request, payload: Record<string, unknown>) {
    await this.authService.requireAdmin(request);
    const { page, pageSize } = this.pagination(payload);
    const from = (page - 1) * pageSize;
    const client = this.supabase.createServiceRoleClient();
    let query = client
      .from('payments')
      .select(
        'id,user_id,package_id,order_code,amount_money,credit_amount,provider,status,bank_message_code,created_at',
        { count: 'exact' },
      );
    const status = this.optionalString(payload.status, 'status');
    if (status) query = query.eq('status', status);
    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw new BadRequestException(error.message);
    const items = data ?? [];
    return { items, page, pageSize, total: count ?? items.length };
  }

  async listTransactions(request: Request, payload: Record<string, unknown>) {
    await this.authService.requireAdmin(request);
    const { page, pageSize } = this.pagination(payload);
    const from = (page - 1) * pageSize;
    const client = this.supabase.createServiceRoleClient();
    const { data, error, count } = await client
      .from('wallet_transactions')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, from + pageSize - 1);
    if (error) throw new BadRequestException(error.message);
    const items = data ?? [];
    return { items, page, pageSize, total: count ?? items.length };
  }

  async listAuditLogs(request: Request, payload: Record<string, unknown>) {
    await this.authService.requireAdmin(request);
    const { page, pageSize } = this.pagination(payload);
    try {
      const result = await this.authRepository.listAuditLogsPage(
        page,
        pageSize,
      );
      const items = result.rows.map((row) => ({
        id: row.id,
        actor_id: row.actor_id,
        action: row.action,
        entity_type: row.entity_type,
        entity_id: row.entity_id,
        created_at: row.created_at,
      }));
      return { items, page, pageSize, total: result.total };
    } catch {
      throw new ServiceUnavailableException('Could not load audit logs');
    }
  }

  pagination(payload: Record<string, unknown>): AdminGptListQuery {
    return {
      page: this.positiveInt(payload.page, 'page', 1, 100_000),
      pageSize: this.positiveInt(payload.pageSize, 'pageSize', 25, 50),
    };
  }

  private positiveInt(
    value: unknown,
    field: string,
    fallback: number,
    max: number,
  ): number {
    if (value === undefined || value === null || value === '') return fallback;
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      throw new BadRequestException(`${field} must be an integer`);
    }
    if (value < 1 || value > max) {
      throw new BadRequestException(`${field} must be between 1 and ${max}`);
    }
    return value;
  }

  private optionalString(value: unknown, field: string): string | undefined {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value !== 'string') {
      throw new BadRequestException(`${field} must be a string`);
    }
    const normalized = value.trim();
    return normalized || undefined;
  }

  private enumString<const T extends readonly string[]>(
    value: unknown,
    allowed: T,
    fallback: T[number],
    field: string,
  ): T[number] {
    if (value === undefined || value === null || value === '') return fallback;
    if (typeof value !== 'string' || !allowed.includes(value)) {
      throw new BadRequestException(
        `${field} must be one of: ${allowed.join(', ')}`,
      );
    }
    return value as T[number];
  }

  private async translationLanguages(
    client: ReturnType<SupabaseService['createServiceRoleClient']>,
    chapterIds: string[],
  ): Promise<Map<string, string[]>> {
    const result = new Map<string, string[]>();
    if (chapterIds.length === 0) return result;

    const { data, error } = await client
      .from('chapter_translations')
      .select('chapter_id,language')
      .in('chapter_id', chapterIds)
      .returns<Array<{ chapter_id: string; language: string }>>();
    if (isMissingChapterTranslationsTableError(error)) return result;
    if (error) throw new BadRequestException(error.message);

    for (const row of data ?? []) {
      const languages = result.get(row.chapter_id) ?? [];
      languages.push(row.language);
      result.set(row.chapter_id, languages);
    }
    return result;
  }
}
