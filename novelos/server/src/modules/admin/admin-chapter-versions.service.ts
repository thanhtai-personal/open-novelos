import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Request } from 'express';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { AuthService } from '@server/root/modules/auth/auth.service';
import {
  buildChapterMarkdownExport,
  buildChapterPdfExport,
} from '@server/root/modules/admin/admin-chapter-export';

type AdminActor = { id: string };

type ChapterRow = {
  canonical_url: string | null;
  chapter_number: number;
  content: string | null;
  content_hash: string | null;
  id: string;
  published_at: string | null;
  story_id: string;
  title: string;
  updated_at: string | null;
  version: number;
};

type ChapterVersionRow = {
  chapter_id: string;
  content: string;
  content_hash: string;
  created_at: string;
  edit_note: string | null;
  edited_by: string | null;
  id: string;
  version: number;
};

type StoryRow = {
  author_name: string;
  copyright_notice: string | null;
  pen_name: string | null;
  slug: string;
  title: string;
};

@Injectable()
export class AdminChapterVersionsService {
  constructor(
    private readonly authService: AuthService,
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async listVersions(request: Request, chapterId: string) {
    await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapter_versions')
      .select(
        'id,chapter_id,version,content_hash,edited_by,edit_note,created_at',
      )
      .eq('chapter_id', chapterId)
      .order('version', { ascending: false })
      .returns<Omit<ChapterVersionRow, 'content'>[]>();
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async exportMarkdown(request: Request, chapterId: string) {
    await this.authService.requireAdmin(request);
    const chapter = await this.findChapter(chapterId);
    const story = await this.findStory(chapter.story_id);
    return buildChapterMarkdownExport(this.buildExportInput(chapter, story));
  }

  async exportPdf(request: Request, chapterId: string) {
    await this.authService.requireAdmin(request);
    const chapter = await this.findChapter(chapterId);
    const story = await this.findStory(chapter.story_id);
    return buildChapterPdfExport(this.buildExportInput(chapter, story));
  }

  private buildExportInput(chapter: ChapterRow, story: StoryRow) {
    return {
      authorName: story.author_name,
      canonicalUrl: chapter.canonical_url,
      chapterNumber: chapter.chapter_number,
      content: chapter.content ?? '',
      contentHash: chapter.content_hash,
      copyrightNotice: story.copyright_notice,
      penName: story.pen_name,
      publishedAt: chapter.published_at,
      storySlug: story.slug,
      storyTitle: story.title,
      title: chapter.title,
      updatedAt: chapter.updated_at,
      version: chapter.version,
    };
  }

  async restoreVersion(request: Request, chapterId: string, version: string) {
    const actor = await this.authService.requireAdmin(request);
    const selectedVersion = await this.findVersion(chapterId, Number(version));
    const nextVersion = (await this.findLatestVersionNumber(chapterId)) + 1;
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapters')
      .update({
        content: selectedVersion.content,
        content_hash: selectedVersion.content_hash,
        edited_by: actor.id,
        updated_at: new Date().toISOString(),
        version: nextVersion,
      })
      .eq('id', chapterId)
      .select('*')
      .single<ChapterRow>();
    if (error) throw new BadRequestException(error.message);
    await this.insertRestoredVersion(
      chapterId,
      selectedVersion,
      nextVersion,
      actor,
    );
    await this.log(actor.id, 'chapter.version.restore', 'chapter', chapterId, {
      fromVersion: selectedVersion.version,
      newVersion: nextVersion,
    });
    return data;
  }

  private async findChapter(chapterId: string): Promise<ChapterRow> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapters')
      .select(
        'id,story_id,chapter_number,title,content,version,content_hash,published_at,updated_at,canonical_url',
      )
      .eq('id', chapterId)
      .maybeSingle<ChapterRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Chapter not found');
    return data;
  }

  private async findStory(storyId: string): Promise<StoryRow> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('stories')
      .select('title,slug,author_name,pen_name,copyright_notice')
      .eq('id', storyId)
      .maybeSingle<StoryRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Story not found');
    return data;
  }

  private async findVersion(chapterId: string, version: number) {
    if (!Number.isInteger(version) || version < 1) {
      throw new BadRequestException('Invalid chapter version');
    }
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapter_versions')
      .select(
        'id,chapter_id,version,content,content_hash,edited_by,edit_note,created_at',
      )
      .eq('chapter_id', chapterId)
      .eq('version', version)
      .maybeSingle<ChapterVersionRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Chapter version not found');
    return data;
  }

  private async findLatestVersionNumber(chapterId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapter_versions')
      .select('version')
      .eq('chapter_id', chapterId)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle<{ version: number | null }>();
    if (error) throw new BadRequestException(error.message);
    return Number(data?.version ?? 0);
  }

  private async insertRestoredVersion(
    chapterId: string,
    selectedVersion: ChapterVersionRow,
    nextVersion: number,
    actor: AdminActor,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { error } = await client.from('chapter_versions').insert({
      chapter_id: chapterId,
      content: selectedVersion.content,
      content_hash: selectedVersion.content_hash,
      edit_note: `Restored from version ${selectedVersion.version}`,
      edited_by: actor.id,
      version: nextVersion,
    });
    if (error) throw new BadRequestException(error.message);
  }

  private async log(
    actorId: string,
    action: string,
    entityType: string,
    entityId: string,
    metadata: unknown,
  ) {
    try {
      await this.authRepository.recordAuditLog(
        actorId,
        action,
        entityType,
        entityId,
        metadata,
      );
    } catch {
      throw new BadRequestException(
        'Could not record chapter version audit event',
      );
    }
    return;
  }
}
