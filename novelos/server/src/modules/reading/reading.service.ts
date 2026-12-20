import { BadRequestException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { UpsertReadingProgressDto } from '@server/root/modules/reading/dto/upsert-reading-progress.dto';
import {
  READING_PROGRESS_SELECT,
  buildReadingProgressPayload,
  mapReadingProgressRow,
  type ReadingProgressRow,
} from '@server/root/modules/reading/reading-progress-record';

@Injectable()
export class ReadingService {
  constructor(
    private readonly authService: AuthService,
    private readonly supabase: SupabaseService,
  ) {}

  async listProgress(request: Request) {
    const user = await this.authService.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('reading_progress')
      .select(READING_PROGRESS_SELECT)
      .eq('user_id', user.id)
      .order('updated_at', { ascending: false })
      .limit(100);
    if (error) throw new BadRequestException(error.message);
    return ((data ?? []) as ReadingProgressRow[]).map(mapReadingProgressRow);
  }

  async upsertProgress(request: Request, dto: UpsertReadingProgressDto) {
    const user = await this.authService.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const payload = buildReadingProgressPayload(
      dto,
      user.id,
      new Date().toISOString(),
    );
    const { data, error } = await client
      .from('reading_progress')
      .upsert(payload, { onConflict: 'user_id,story_slug,chapter_slug' })
      .select(READING_PROGRESS_SELECT)
      .single<ReadingProgressRow>();
    if (error) throw new BadRequestException(error.message);
    return mapReadingProgressRow(data);
  }
}
