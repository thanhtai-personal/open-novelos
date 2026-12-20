import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request } from 'express';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { buildAdminChapterPayload } from '@server/root/modules/admin/admin-chapter-payload';
import { buildChapterRefundRpcParams } from '@server/root/modules/admin/admin-chapter-refund';
import {
  type AdminDashboardChapterRow,
  type AdminDashboardPaymentRow,
  type AdminDashboardTransactionRow,
  type AdminDashboardUserRow,
  buildAdminDashboard,
} from '@server/root/modules/admin/admin-dashboard';
import { buildAdminStoryPayload } from '@server/root/modules/admin/admin-story-payload';
import type { RejectPaymentDto } from '@server/root/modules/admin/dto/reject-payment.dto';
import type { RefundChapterPurchasesDto } from '@server/root/modules/admin/dto/refund-chapter-purchases.dto';
import type { ScheduleChapterDto } from '@server/root/modules/admin/dto/schedule-chapter.dto';
import type { UpdateUserStatusDto } from '@server/root/modules/admin/dto/update-user-status.dto';
import type { UpsertChapterDto } from '@server/root/modules/admin/dto/upsert-chapter.dto';
import type { UpsertStoryDto } from '@server/root/modules/admin/dto/upsert-story.dto';
import type { WalletAdjustmentDto } from '@server/root/modules/admin/dto/wallet-adjustment.dto';
import {
  DEFAULT_CHAPTER_LANGUAGE,
  normalizeChapterLanguage,
} from '@server/root/common/chapter-language';

type AdminEntityRow = {
  id: string;
  version?: number | null;
};

type AdminUserRow = {
  id: string;
  email: string | null;
  status: string;
  status_reason: string | null;
  status_updated_at: string | null;
};

type ChapterVersionRow = {
  version: number | null;
};

type RpcResult = {
  data: unknown;
  error: { message: string } | null;
};

@Injectable()
export class AdminService {
  constructor(
    private readonly authService: AuthService,
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async dashboard(request: Request) {
    await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const [payments, users, chapters, transactions] = await Promise.all([
      client.from('payments').select('id,status,amount_money,created_at'),
      this.authRepository
        .listUserCreatedAt()
        .then((data) => ({ data, error: null })),
      client
        .from('chapters')
        .select('id,title,status,paid_publish_at,published_at'),
      client
        .from('wallet_transactions')
        .select('type,status,amount,chapter_id')
        .eq('type', 'unlock_chapter')
        .limit(5000),
    ]);
    if (payments.error) throw new BadRequestException(payments.error.message);
    if (chapters.error) throw new BadRequestException(chapters.error.message);
    if (transactions.error) {
      throw new BadRequestException(transactions.error.message);
    }
    return buildAdminDashboard({
      chapters: (chapters.data ?? []) as AdminDashboardChapterRow[],
      payments: (payments.data ?? []) as AdminDashboardPaymentRow[],
      transactions: (transactions.data ?? []) as AdminDashboardTransactionRow[],
      users: (users.data ?? []) as AdminDashboardUserRow[],
    });
  }

  async createStory(request: Request, dto: UpsertStoryDto) {
    const actor = await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('stories')
      .insert(buildAdminStoryPayload(dto))
      .select('*')
      .single<AdminEntityRow>();
    if (error) throw new BadRequestException(error.message);
    await this.log(actor.id, 'story.create', 'story', data.id, dto);
    return data;
  }

  async updateStory(request: Request, id: string, dto: UpsertStoryDto) {
    const actor = await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('stories')
      .update(buildAdminStoryPayload(dto))
      .eq('id', id)
      .select('*')
      .single<AdminEntityRow>();
    if (error) throw new BadRequestException(error.message);
    await this.log(actor.id, 'story.update', 'story', id, dto);
    return data;
  }

  async createChapter(request: Request, dto: UpsertChapterDto) {
    const actor = await this.authService.requireAdmin(request);
    const language = normalizeChapterLanguage(dto.language);
    if (language !== DEFAULT_CHAPTER_LANGUAGE) {
      throw new BadRequestException(
        'Create the Vietnamese source chapter before adding translations',
      );
    }

    const payload = buildAdminChapterPayload(dto, actor.id);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapters')
      .insert(payload.chapter)
      .select('*')
      .single<AdminEntityRow>();
    if (error) throw new BadRequestException(error.message);
    await this.upsertChapterTranslation(data.id, payload.translation);
    await this.createChapterVersion(data.id, payload.version, actor.id);
    await this.log(actor.id, 'chapter.create', 'chapter', data.id, dto);
    return data;
  }

  async updateChapter(request: Request, id: string, dto: UpsertChapterDto) {
    const actor = await this.authService.requireAdmin(request);
    const payload = buildAdminChapterPayload(dto, actor.id);
    const language = normalizeChapterLanguage(dto.language);
    const client = this.supabase.createServiceRoleClient();

    if (language !== DEFAULT_CHAPTER_LANGUAGE) {
      await this.upsertChapterTranslation(id, payload.translation);
      const { data, error } = await client
        .from('chapters')
        .update({ updated_at: new Date().toISOString() })
        .eq('id', id)
        .select('*')
        .single<AdminEntityRow>();
      if (error) throw new BadRequestException(error.message);
      await this.log(
        actor.id,
        'chapter.translation.update',
        'chapter',
        id,
        dto,
      );
      return data as unknown;
    }

    const { data, error } = await client
      .from('chapters')
      .update(payload.chapter)
      .eq('id', id)
      .select('*')
      .single<AdminEntityRow>();
    if (error) throw new BadRequestException(error.message);
    await this.upsertChapterTranslation(id, payload.translation);
    await this.createChapterVersion(id, payload.version, actor.id);
    await this.log(actor.id, 'chapter.update', 'chapter', id, dto);
    return data as unknown;
  }

  async publishChapter(request: Request, chapterId: string) {
    const actor = await this.authService.requireAdmin(request);
    const publishedAt = new Date().toISOString();
    const payload = {
      paid_publish_at: publishedAt,
      published_at: publishedAt,
      status: 'published',
    };
    const chapter = await this.updateChapterPublication(chapterId, payload);
    await this.log(actor.id, 'chapter.publish', 'chapter', chapterId, payload);
    return chapter;
  }

  async scheduleChapter(
    request: Request,
    chapterId: string,
    dto: ScheduleChapterDto,
  ) {
    const actor = await this.authService.requireAdmin(request);
    const payload = {
      free_publish_at: dto.freePublishAt ?? null,
      paid_publish_at: dto.publishAt,
      published_at: null,
      status: 'scheduled',
      syndication_publish_at: dto.syndicationPublishAt ?? null,
    };
    const chapter = await this.updateChapterPublication(chapterId, payload);
    await this.log(actor.id, 'chapter.schedule', 'chapter', chapterId, payload);
    return chapter;
  }

  async confirmPayment(request: Request, paymentId: string) {
    const actor = await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('confirm_manual_payment', {
      p_actor_id: actor.id,
      p_payment_id: paymentId,
    })) as RpcResult;
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async rejectPayment(
    request: Request,
    paymentId: string,
    dto: RejectPaymentDto,
  ) {
    const actor = await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('reject_manual_payment', {
      p_actor_id: actor.id,
      p_payment_id: paymentId,
      p_reason: dto.reason.trim(),
    })) as RpcResult;
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async adjustWallet(request: Request, dto: WalletAdjustmentDto) {
    const actor = await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc('admin_adjust_wallet', {
      p_actor_id: actor.id,
      p_user_id: dto.userId,
      p_amount: dto.amount,
      p_note: dto.reason,
    })) as RpcResult;
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async refundChapterPurchases(
    request: Request,
    chapterId: string,
    dto: RefundChapterPurchasesDto,
  ) {
    const actor = await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc(
      'admin_refund_chapter_purchases',
      buildChapterRefundRpcParams(actor.id, {
        chapterId,
        note: dto.note,
      }),
    )) as RpcResult;
    if (error) throw new BadRequestException(error.message);
    return data;
  }

  async listTransactions(request: Request) {
    await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('wallet_transactions')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    if (error) throw new BadRequestException(error.message);
    return (data ?? []) as unknown[];
  }

  async updateUserStatus(
    request: Request,
    userId: string,
    dto: UpdateUserStatusDto,
  ) {
    const actor = await this.authService.requireAdmin(request);
    if (actor.id === userId && dto.status !== 'active') {
      throw new BadRequestException('Admin cannot lock or disable own account');
    }

    const payload = {
      status: dto.status,
      status_reason: dto.reason?.trim() || null,
      status_updated_at: new Date().toISOString(),
    };
    let data: AdminUserRow;
    try {
      data = await this.authRepository.updateUserStatus(
        userId,
        dto.status,
        payload.status_reason,
        actor.id,
      );
    } catch (error) {
      if (error instanceof Error && error.message === 'User was not found') {
        throw new NotFoundException('User was not found');
      }
      throw new ServiceUnavailableException('Could not update user status');
    }

    return {
      id: data.id,
      email: data.email,
      status: data.status,
      reason: data.status_reason,
      statusUpdatedAt: data.status_updated_at,
    };
  }

  private async createChapterVersion(
    chapterId: string,
    payload: {
      content: string;
      content_hash: string;
      edit_note: string | null;
    },
    actorId: string,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { data: latestVersion, error: latestError } = await client
      .from('chapter_versions')
      .select('version')
      .eq('chapter_id', chapterId)
      .order('version', { ascending: false })
      .limit(1)
      .maybeSingle<ChapterVersionRow>();
    if (latestError) throw new BadRequestException(latestError.message);

    const nextVersion = Number(latestVersion?.version ?? 0) + 1;
    const { error: versionError } = await client
      .from('chapter_versions')
      .insert({
        chapter_id: chapterId,
        version: nextVersion,
        content: payload.content,
        content_hash: payload.content_hash,
        edit_note: payload.edit_note,
        edited_by: actorId,
      });
    if (versionError) throw new BadRequestException(versionError.message);

    const { error: chapterError } = await client
      .from('chapters')
      .update({ version: nextVersion })
      .eq('id', chapterId);
    if (chapterError) throw new BadRequestException(chapterError.message);
  }

  private async upsertChapterTranslation(
    chapterId: string,
    payload: {
      content: string;
      content_hash: string;
      edited_by: string;
      excerpt: string | null;
      is_ai_translated: boolean;
      language: string;
      title: string;
    },
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { error } = await client.from('chapter_translations').upsert(
      {
        ...payload,
        chapter_id: chapterId,
      },
      { onConflict: 'chapter_id,language' },
    );
    if (error) throw new BadRequestException(error.message);
  }

  private async updateChapterPublication(
    chapterId: string,
    payload: Record<string, string | null>,
  ) {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapters')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('id', chapterId)
      .select('*')
      .single<AdminEntityRow>();
    if (error) throw new BadRequestException(error.message);
    return data;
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
      throw new ServiceUnavailableException(
        'Could not record admin audit event',
      );
    }
    return;
  }
}
