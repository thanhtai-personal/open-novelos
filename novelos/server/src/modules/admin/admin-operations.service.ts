import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request } from 'express';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';
import { mapAdminAuditLog } from '@server/root/modules/admin/admin-audit-log';
import type { GenerateSyndicationScheduleDto } from '@server/root/modules/admin/dto/generate-syndication-schedule.dto';
import type { AdminUsersQueryDto } from '@server/root/modules/admin/dto/admin-users-query.dto';
import type { UpsertCreditPackageDto } from '@server/root/modules/admin/dto/upsert-credit-package.dto';
import type { UpsertSyndicationProgressDto } from '@server/root/modules/admin/dto/upsert-syndication-progress.dto';
import type { UpsertSyndicationDto } from '@server/root/modules/admin/dto/upsert-syndication.dto';
import type { UpsertSubscriptionPlanDto } from '@server/root/modules/admin/dto/upsert-subscription-plan.dto';
import { isMissingChapterTranslationsTableError } from '@server/root/common/chapter-language';
import { AdminSyndicationService } from '@server/root/modules/admin/admin-syndication.service';

type AdminUserListRow = {
  avatar_url: string | null;
  created_at: string;
  display_name: string | null;
  email: string | null;
  username: string | null;
  is_test_account: boolean;
  email_verified_at: string | null;
  id: string;
  last_login_at: string | null;
  role: string;
  status: string;
  status_reason: string | null;
  registration_site: string;
  updated_at: string;
};

type WalletListRow = {
  balance: number;
  locked_balance: number;
  updated_at: string;
  user_id: string;
};

type PaymentListRow = {
  id: string;
};

type CreditPackageRow = {
  id: string;
};

type SubscriptionPlanRow = {
  id: string;
};

type StoryListRow = {
  id: string;
};

type ChapterListRow = {
  id: string;
};

type ChapterTranslationListRow = {
  chapter_id: string;
  content: string;
  excerpt: string | null;
  is_ai_translated: boolean;
  language: string;
  title: string;
  updated_at: string | null;
};

@Injectable()
export class AdminOperationsService {
  constructor(
    private readonly authService: AuthService,
    private readonly supabase: SupabaseService,
    private readonly syndicationService: AdminSyndicationService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async listUsers(request: Request, query: AdminUsersQueryDto = {}) {
    await this.authService.requireAdmin(request);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 25;
    const client = this.supabase.createServiceRoleClient();
    let users: AdminUserListRow[];
    let total: number;
    try {
      const result = await this.authRepository.listAdminUsers(page, pageSize);
      users = result.rows;
      total = result.total;
    } catch {
      throw new ServiceUnavailableException('Could not load admin users');
    }

    const userIds = users.map((user) => user.id);
    if (userIds.length === 0) {
      return { items: [], page, pageSize, total };
    }

    const { data: wallets, error: walletError } = await client
      .from('wallets')
      .select('user_id,balance,locked_balance,updated_at')
      .in('user_id', userIds)
      .returns<WalletListRow[]>();
    if (walletError) throw new BadRequestException(walletError.message);

    const walletsByUserId = new Map(
      (wallets ?? []).map((wallet) => [wallet.user_id, wallet]),
    );

    const items = users.map((user) => {
      const wallet = walletsByUserId.get(user.id);
      return {
        ...user,
        email: user.is_test_account ? null : user.email,
        wallet_balance: wallet?.balance ?? 0,
        wallet_locked_balance: wallet?.locked_balance ?? 0,
        wallet_updated_at: wallet?.updated_at ?? null,
      };
    });
    return { items, page, pageSize, total };
  }

  async listPayments(request: Request) {
    await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('payments')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200)
      .returns<PaymentListRow[]>();
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async listCreditPackages(request: Request) {
    await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('credit_packages')
      .select('id,name,price_vnd,credit_amount,bonus_credit,active,created_at')
      .order('price_vnd', { ascending: true })
      .returns<CreditPackageRow[]>();
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async upsertCreditPackage(
    request: Request,
    id: string | undefined,
    dto: UpsertCreditPackageDto,
  ) {
    const actor = await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const payload = this.mapCreditPackageDto(dto);
    const { data, error } = id
      ? await client
          .from('credit_packages')
          .update(payload)
          .eq('id', id)
          .select('*')
          .single<CreditPackageRow>()
      : await client
          .from('credit_packages')
          .insert(payload)
          .select('*')
          .single<CreditPackageRow>();
    if (error) throw new BadRequestException(error.message);
    await this.log(
      actor.id,
      id ? 'credit_package.update' : 'credit_package.create',
      'credit_package',
      data.id,
      dto,
    );
    return data;
  }

  async listSubscriptionPlans(request: Request) {
    await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('subscription_plans')
      .select(
        'id,name,price_vnd,duration_days,monthly_credit,early_access,audio_access,active,created_at',
      )
      .order('price_vnd', { ascending: true })
      .returns<SubscriptionPlanRow[]>();
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async upsertSubscriptionPlan(
    request: Request,
    id: string | undefined,
    dto: UpsertSubscriptionPlanDto,
  ) {
    const actor = await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const payload = this.mapSubscriptionPlanDto(dto);
    const { data, error } = id
      ? await client
          .from('subscription_plans')
          .update(payload)
          .eq('id', id)
          .select('*')
          .single<SubscriptionPlanRow>()
      : await client
          .from('subscription_plans')
          .insert(payload)
          .select('*')
          .single<SubscriptionPlanRow>();
    if (error) throw new BadRequestException(error.message);
    await this.log(
      actor.id,
      id ? 'subscription_plan.update' : 'subscription_plan.create',
      'subscription_plan',
      data.id,
      dto,
    );
    return data;
  }

  async listStories(request: Request) {
    await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('stories')
      .select(
        'id,title,slug,author_name,pen_name,summary,description,cover_url,status,genre,total_chapters,free_chapter_count,started_at,canon_version,copyright_notice,seo_intro,created_at,updated_at',
      )
      .order('updated_at', { ascending: false })
      .limit(200)
      .returns<StoryListRow[]>();
    if (error) throw new BadRequestException(error.message);
    return data ?? [];
  }

  async listChapters(request: Request) {
    await this.authService.requireAdmin(request);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('chapters')
      .select(
        'id,story_id,chapter_number,title,slug,content,excerpt,status,access_type,price_credit,paid_publish_at,free_publish_at,syndication_publish_at,version,content_hash,published_at,updated_at,meta_title,meta_description,canonical_url',
      )
      .order('updated_at', { ascending: false })
      .limit(200)
      .returns<ChapterListRow[]>();
    if (error) throw new BadRequestException(error.message);

    const chapters = data ?? [];
    const chapterIds = chapters.map((chapter) => chapter.id);
    if (chapterIds.length === 0) return chapters;

    const { data: translations, error: translationError } = await client
      .from('chapter_translations')
      .select(
        'chapter_id,language,title,content,excerpt,is_ai_translated,updated_at',
      )
      .in('chapter_id', chapterIds)
      .returns<ChapterTranslationListRow[]>();
    if (isMissingChapterTranslationsTableError(translationError)) {
      return chapters.map((chapter) => ({
        ...chapter,
        translations: [],
      }));
    }
    if (translationError) {
      throw new BadRequestException(translationError.message);
    }

    const translationsByChapterId = new Map<
      string,
      ChapterTranslationListRow[]
    >();
    for (const translation of translations ?? []) {
      const chapterTranslations =
        translationsByChapterId.get(translation.chapter_id) ?? [];
      chapterTranslations.push(translation);
      translationsByChapterId.set(translation.chapter_id, chapterTranslations);
    }

    return chapters.map((chapter) => ({
      ...chapter,
      translations: translationsByChapterId.get(chapter.id) ?? [],
    }));
  }

  async listAuditLogs(request: Request) {
    await this.authService.requireAdmin(request);
    try {
      return (await this.authRepository.listAuditLogs(200)).map(
        mapAdminAuditLog,
      );
    } catch {
      throw new ServiceUnavailableException('Could not load audit logs');
    }
  }

  async listSyndication(request: Request) {
    return this.syndicationService.listSyndication(request);
  }

  async upsertSyndication(request: Request, dto: UpsertSyndicationDto) {
    return this.syndicationService.upsertSyndication(request, dto);
  }

  async listSyndicationProgress(request: Request, storyId?: string) {
    return this.syndicationService.listSyndicationProgress(request, storyId);
  }

  async upsertSyndicationProgress(
    request: Request,
    dto: UpsertSyndicationProgressDto,
  ) {
    return this.syndicationService.upsertSyndicationProgress(request, dto);
  }

  async generateSyndicationSchedule(
    request: Request,
    dto: GenerateSyndicationScheduleDto,
  ) {
    return this.syndicationService.generateSyndicationSchedule(request, dto);
  }

  private mapCreditPackageDto(dto: UpsertCreditPackageDto) {
    return {
      active: dto.active ?? true,
      bonus_credit: dto.bonusCredit ?? 0,
      credit_amount: dto.creditAmount,
      name: dto.name,
      price_vnd: dto.priceVnd,
    };
  }

  private mapSubscriptionPlanDto(dto: UpsertSubscriptionPlanDto) {
    return {
      active: dto.active ?? true,
      audio_access: dto.audioAccess ?? false,
      duration_days: dto.durationDays,
      early_access: dto.earlyAccess ?? false,
      monthly_credit: dto.monthlyCredit ?? 0,
      name: dto.name,
      price_vnd: dto.priceVnd,
    };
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
