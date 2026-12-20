import { BadRequestException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { GenerateSyndicationScheduleDto } from '@server/root/modules/admin/dto/generate-syndication-schedule.dto';
import type { UpsertSyndicationProgressDto } from '@server/root/modules/admin/dto/upsert-syndication-progress.dto';
import type { UpsertSyndicationDto } from '@server/root/modules/admin/dto/upsert-syndication.dto';
import {
  SYNDICATION_PLATFORM_PLANS,
  VIETNAM_UTC_OFFSET_HOURS,
  type AdminActor,
  type ChapterScheduleRow,
  type NewSyndicationScheduleRow,
  type StoryListRow,
  type SyndicationProgressRow,
  type SyndicationRow,
} from '@server/root/modules/admin/admin-syndication-plan';

@Injectable()
export class AdminSyndicationService {
  constructor(
    private readonly authService: AuthService,
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async listSyndication(request: Request) {
    await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('syndications')
      .select('*')
      .order('planned_at', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(200)
      .returns<SyndicationRow[]>();
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async upsertSyndication(request: Request, dto: UpsertSyndicationDto) {
    const actor = await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const payload = this.mapSyndicationDto(dto, actor);
    const { data, error } = dto.id
      ? await client
          .from('syndications')
          .update(payload)
          .eq('id', dto.id)
          .select('*')
          .single<SyndicationRow>()
      : await client
          .from('syndications')
          .insert(payload)
          .select('*')
          .single<SyndicationRow>();
    if (error) throw new BadRequestException(error.message);
    await this.log(
      actor.id,
      dto.id ? 'syndication.update' : 'syndication.create',
      'syndication',
      data.id,
      dto,
    );
    await this.syncSyndicationProgressFromPosted(data, actor);
    return data;
  }

  async listSyndicationProgress(request: Request, storyId?: string) {
    await this.authService.requireAdmin(request);
    const targetStoryId = storyId ?? (await this.findDefaultStoryId());
    if (!targetStoryId) return [];

    const releaseReadyChapter =
      await this.findReleaseReadyChapterNumber(targetStoryId);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('syndication_platform_progress')
      .select('*')
      .eq('story_id', targetStoryId)
      .returns<SyndicationProgressRow[]>();
    if (error) throw new BadRequestException(error.message);

    const progressByPlatform = new Map(
      (data ?? []).map((row) => [row.platform, row]),
    );

    return SYNDICATION_PLATFORM_PLANS.map((plan) => {
      const progress = progressByPlatform.get(plan.platform);
      const lastPublishedChapter = progress?.last_published_chapter ?? 0;
      const targetChapter = Math.max(1, releaseReadyChapter - plan.lag);
      const missingCount = Math.max(0, targetChapter - lastPublishedChapter);

      return {
        id: progress?.id ?? null,
        story_id: targetStoryId,
        platform: plan.platform,
        platform_label: plan.label,
        target_lag: plan.lag,
        planned_time: plan.time,
        release_ready_chapter: releaseReadyChapter,
        target_chapter: releaseReadyChapter > 0 ? targetChapter : 0,
        missing_count: releaseReadyChapter > 0 ? missingCount : 0,
        last_published_at: progress?.last_published_at ?? null,
        last_published_chapter: lastPublishedChapter,
        note: progress?.note ?? null,
        status: progress?.status ?? 'active',
        updated_at: progress?.updated_at ?? null,
      };
    });
  }

  async upsertSyndicationProgress(
    request: Request,
    dto: UpsertSyndicationProgressDto,
  ) {
    const actor = await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const payload = {
      actor_id: actor.id,
      last_published_chapter: dto.lastPublishedChapter,
      note: dto.note ?? null,
      platform: dto.platform,
      status: dto.status ?? 'active',
      story_id: dto.storyId,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await client
      .from('syndication_platform_progress')
      .upsert(payload, { onConflict: 'story_id,platform' })
      .select('*')
      .single<SyndicationProgressRow>();
    if (error) throw new BadRequestException(error.message);

    await this.log(
      actor.id,
      'syndication_progress.update',
      'syndication_progress',
      data.id,
      dto,
    );
    return data;
  }

  async generateSyndicationSchedule(
    request: Request,
    dto: GenerateSyndicationScheduleDto,
  ) {
    const actor = await this.authService.requireAdmin(request);
    const releaseReadyChapter = await this.findReleaseReadyChapterNumber(
      dto.storyId,
    );
    if (releaseReadyChapter <= 0) {
      return {
        createdCount: 0,
        releaseReadyChapter,
        skippedReason: 'NO_RELEASE_READY_CHAPTER',
      };
    }

    const progressRows = await this.findProgressRows(dto.storyId);
    const chaptersByNumber = await this.findPublishedChaptersByStory(
      dto.storyId,
    );
    const rowsToCreate: NewSyndicationScheduleRow[] = [];

    for (const plan of SYNDICATION_PLATFORM_PLANS) {
      const progress = progressRows.get(plan.platform);
      if (progress?.status === 'paused') continue;

      const lastPublishedChapter = progress?.last_published_chapter ?? 0;
      const targetChapter = Math.max(1, releaseReadyChapter - plan.lag);
      if (targetChapter <= lastPublishedChapter) continue;

      const chapterNumbers = Array.from(
        { length: targetChapter - lastPublishedChapter },
        (_, index) => lastPublishedChapter + index + 1,
      );

      chapterNumbers.forEach((chapterNumber, index) => {
        const chapter = chaptersByNumber.get(chapterNumber);
        if (!chapter) return;

        rowsToCreate.push({
          actor_id: actor.id,
          chapter_id: chapter.id,
          note: `Auto từ publishing/ke-hoach-dang-da-kenh.md; C=${releaseReadyChapter}, lag=${plan.lag}.`,
          planned_at: this.createPlannedAt(plan.time, index),
          platform: plan.platform,
          status: 'scheduled',
          updated_at: new Date().toISOString(),
          version: 1,
        });
      });
    }

    if (rowsToCreate.length === 0) {
      return { createdCount: 0, releaseReadyChapter };
    }

    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('syndications')
      .upsert(rowsToCreate, {
        ignoreDuplicates: true,
        onConflict: 'chapter_id,platform,version',
      })
      .select('*')
      .returns<SyndicationRow[]>();
    if (error) throw new BadRequestException(error.message);

    await this.log(
      actor.id,
      'syndication.schedule.generate',
      'syndication',
      actor.id,
      {
        createdCount: data?.length ?? 0,
        releaseReadyChapter,
        storyId: dto.storyId,
      },
    );

    return {
      createdCount: data?.length ?? 0,
      items: data ?? [],
      releaseReadyChapter,
    };
  }

  private mapSyndicationDto(dto: UpsertSyndicationDto, actor: AdminActor) {
    return {
      actor_id: actor.id,
      chapter_id: dto.chapterId,
      note: dto.note ?? null,
      planned_at: dto.plannedAt ?? null,
      platform: dto.platform,
      published_at: dto.publishedAt ?? null,
      status: dto.status ?? 'not_posted',
      updated_at: new Date().toISOString(),
      url: dto.url ?? null,
      version: dto.version ?? 1,
    };
  }

  private async findDefaultStoryId(): Promise<string | null> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('stories')
      .select('id')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle<StoryListRow>();
    if (error) throw new BadRequestException(error.message);
    return data?.id ?? null;
  }

  private async findReleaseReadyChapterNumber(storyId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapters')
      .select('chapter_number')
      .eq('story_id', storyId)
      .eq('status', 'published')
      .order('chapter_number', { ascending: false })
      .limit(1)
      .maybeSingle<{ chapter_number: number }>();
    if (error) throw new BadRequestException(error.message);
    return data?.chapter_number ?? 0;
  }

  private async findProgressRows(storyId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('syndication_platform_progress')
      .select('*')
      .eq('story_id', storyId)
      .returns<SyndicationProgressRow[]>();
    if (error) throw new BadRequestException(error.message);
    return new Map((data ?? []).map((row) => [row.platform, row]));
  }

  private async findPublishedChaptersByStory(storyId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapters')
      .select('id,chapter_number')
      .eq('story_id', storyId)
      .eq('status', 'published')
      .returns<ChapterScheduleRow[]>();
    if (error) throw new BadRequestException(error.message);
    return new Map(
      (data ?? []).map((chapter) => [chapter.chapter_number, chapter]),
    );
  }

  private createPlannedAt(slotTime: string, chapterOffset: number) {
    const [hourText, minuteText] = slotTime.split(':');
    const slotHour = Number(hourText);
    const slotMinute = Number(minuteText);
    const now = new Date();
    const vietnamNow = new Date(
      now.getTime() + VIETNAM_UTC_OFFSET_HOURS * 60 * 60 * 1000,
    );
    const slotMinutes = slotHour * 60 + slotMinute;
    const currentMinutes =
      vietnamNow.getUTCHours() * 60 + vietnamNow.getUTCMinutes();
    const baseDayOffset = slotMinutes <= currentMinutes ? 1 : 0;
    const plannedUtc = Date.UTC(
      vietnamNow.getUTCFullYear(),
      vietnamNow.getUTCMonth(),
      vietnamNow.getUTCDate() + baseDayOffset + chapterOffset,
      slotHour - VIETNAM_UTC_OFFSET_HOURS,
      slotMinute,
    );
    return new Date(plannedUtc).toISOString();
  }

  private async syncSyndicationProgressFromPosted(
    syndication: SyndicationRow,
    actor: AdminActor,
  ) {
    if (
      syndication.status !== 'posted' ||
      !syndication.chapter_id ||
      !syndication.platform
    ) {
      return;
    }

    const client = this.supabase.createServiceRoleClient();
    const { data: chapter, error: chapterError } = await client
      .from('chapters')
      .select('story_id,chapter_number')
      .eq('id', syndication.chapter_id)
      .maybeSingle<{ story_id: string; chapter_number: number }>();
    if (chapterError) throw new BadRequestException(chapterError.message);
    if (!chapter) return;

    const { data: progress, error: progressError } = await client
      .from('syndication_platform_progress')
      .select('*')
      .eq('story_id', chapter.story_id)
      .eq('platform', syndication.platform)
      .maybeSingle<SyndicationProgressRow>();
    if (progressError) throw new BadRequestException(progressError.message);

    if (progress && progress.last_published_chapter >= chapter.chapter_number) {
      return;
    }

    const { error } = await client.from('syndication_platform_progress').upsert(
      {
        actor_id: actor.id,
        last_published_at:
          syndication.published_at ??
          syndication.planned_at ??
          new Date().toISOString(),
        last_published_chapter: chapter.chapter_number,
        platform: syndication.platform,
        status: 'active',
        story_id: chapter.story_id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'story_id,platform' },
    );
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
      throw new BadRequestException('Could not record syndication audit event');
    }
    return;
  }
}
