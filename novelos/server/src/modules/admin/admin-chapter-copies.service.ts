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
import { buildDuplicatedChapterDraft } from '@server/root/modules/admin/admin-chapter-copy';
import { DuplicateChapterDto } from '@server/root/modules/admin/dto/duplicate-chapter.dto';

type ChapterCopySourceRow = {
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

@Injectable()
export class AdminChapterCopiesService {
  constructor(
    private readonly authService: AuthService,
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async duplicateChapter(
    request: Request,
    sourceChapterId: string,
    dto: DuplicateChapterDto,
  ) {
    const actor = await this.authService.requireAdmin(request);
    const source = await this.findSourceChapter(sourceChapterId);
    const duplicate = buildDuplicatedChapterDraft(
      source,
      dto,
      actor.id,
      new Date().toISOString(),
    );

    const client = this.supabase.createServiceRoleClient();
    const { data: chapter, error } = await client
      .from('chapters')
      .insert(duplicate.chapter)
      .select('*')
      .single();
    if (error) throw new BadRequestException(error.message);

    await this.insertInitialVersion(chapter.id, duplicate.version);
    await this.log(actor.id, 'chapter.duplicate', 'chapter', chapter.id, {
      ...duplicate.auditMetadata,
      targetChapterNumber: dto.chapterNumber,
    });
    return chapter;
  }

  private async findSourceChapter(
    sourceChapterId: string,
  ): Promise<ChapterCopySourceRow> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapters')
      .select(
        [
          'id',
          'story_id',
          'chapter_number',
          'content',
          'excerpt',
          'access_type',
          'price_credit',
          'meta_title',
          'meta_description',
          'canonical_url',
        ].join(','),
      )
      .eq('id', sourceChapterId)
      .maybeSingle<ChapterCopySourceRow>();
    if (error) throw new BadRequestException(error.message);
    if (!data) throw new NotFoundException('Chapter not found');
    return data;
  }

  private async insertInitialVersion(
    chapterId: string,
    version: ReturnType<typeof buildDuplicatedChapterDraft>['version'],
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { error } = await client.from('chapter_versions').insert({
      ...version,
      chapter_id: chapterId,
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
        'Could not record chapter copy audit event',
      );
    }
    return;
  }
}
