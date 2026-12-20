import { BadRequestException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { UpdateNotificationPreferencesDto } from '@server/root/modules/notifications/dto/update-notification-preferences.dto';

type NotificationRow = {
  id: string;
  type: string;
  title: string;
  content: string;
  read_at: string | null;
  created_at: string;
};

type NotificationPreferenceRow = {
  user_id: string;
  new_chapter_enabled: boolean;
  audio_enabled: boolean;
  promotion_enabled: boolean;
  system_enabled: boolean;
  email_new_chapter_enabled: boolean;
  email_transaction_enabled: boolean;
  email_unlock_enabled: boolean;
  updated_at: string;
};

@Injectable()
export class NotificationsService {
  constructor(
    private readonly authService: AuthService,
    private readonly supabase: SupabaseService,
  ) {}

  async listNotifications(request: Request) {
    const user = await this.authService.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('notifications')
      .select('id,type,title,content,read_at,created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) throw new BadRequestException(error.message);
    return ((data ?? []) as NotificationRow[]).map((row) =>
      this.mapNotification(row),
    );
  }

  async markAsRead(request: Request, notificationId: string) {
    const user = await this.authService.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', notificationId)
      .eq('user_id', user.id)
      .select('id,type,title,content,read_at,created_at')
      .single<NotificationRow>();
    if (error) throw new BadRequestException(error.message);
    return this.mapNotification(data);
  }

  async getPreferences(request: Request) {
    const user = await this.authService.requireUser(request);
    return this.ensurePreferences(user.id);
  }

  async updatePreferences(
    request: Request,
    dto: UpdateNotificationPreferencesDto,
  ) {
    const user = await this.authService.requireUser(request);
    const client = this.supabase.createServiceRoleClient();
    const payload: Record<string, unknown> = {
      user_id: user.id,
      updated_at: new Date().toISOString(),
    };
    if (dto.newChapterEnabled !== undefined) {
      payload.new_chapter_enabled = dto.newChapterEnabled;
    }
    if (dto.audioEnabled !== undefined)
      payload.audio_enabled = dto.audioEnabled;
    if (dto.promotionEnabled !== undefined) {
      payload.promotion_enabled = dto.promotionEnabled;
    }
    if (dto.systemEnabled !== undefined) {
      payload.system_enabled = dto.systemEnabled;
    }
    if (dto.emailNewChapterEnabled !== undefined) {
      payload.email_new_chapter_enabled = dto.emailNewChapterEnabled;
    }
    if (dto.emailTransactionEnabled !== undefined) {
      payload.email_transaction_enabled = dto.emailTransactionEnabled;
    }
    if (dto.emailUnlockEnabled !== undefined) {
      payload.email_unlock_enabled = dto.emailUnlockEnabled;
    }
    const { data, error } = await client
      .from('notification_preferences')
      .upsert(payload, { onConflict: 'user_id' })
      .select('*')
      .single<NotificationPreferenceRow>();
    if (error) throw new BadRequestException(error.message);
    return this.mapPreferences(data);
  }

  private async ensurePreferences(userId: string) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('notification_preferences')
      .upsert({ user_id: userId }, { onConflict: 'user_id' })
      .select('*')
      .single<NotificationPreferenceRow>();
    if (error) throw new BadRequestException(error.message);
    return this.mapPreferences(data);
  }

  private mapNotification(row: NotificationRow) {
    return {
      id: row.id,
      type: row.type,
      title: row.title,
      content: row.content,
      readAt: row.read_at,
      createdAt: row.created_at,
    };
  }

  private mapPreferences(row: NotificationPreferenceRow) {
    return {
      userId: row.user_id,
      newChapterEnabled: row.new_chapter_enabled,
      audioEnabled: row.audio_enabled,
      promotionEnabled: row.promotion_enabled,
      systemEnabled: row.system_enabled,
      emailNewChapterEnabled: row.email_new_chapter_enabled,
      emailTransactionEnabled: row.email_transaction_enabled,
      emailUnlockEnabled: row.email_unlock_enabled,
      updatedAt: row.updated_at,
    };
  }
}
