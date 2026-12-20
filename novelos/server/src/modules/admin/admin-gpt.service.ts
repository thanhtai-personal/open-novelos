import { BadRequestException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AiCreditsService } from '@server/root/modules/ai/ai-credits.service';
import type { UpsertAiCreditPackageDto } from '@server/root/modules/ai/dto/upsert-ai-credit-package.dto';
import { AdminChapterCopiesService } from '@server/root/modules/admin/admin-chapter-copies.service';
import { AdminChapterVersionsService } from '@server/root/modules/admin/admin-chapter-versions.service';
import type { AdminGptCommand } from '@server/root/modules/admin/admin-gpt.controller';
import { AdminGptReadService } from '@server/root/modules/admin/admin-gpt-read.service';
import { AdminLandingSettingsService } from '@server/root/modules/admin/admin-landing-settings.service';
import { AdminOperationsService } from '@server/root/modules/admin/admin-operations.service';
import { AdminSkillsService } from '@server/root/modules/admin/admin-skills.service';
import { AdminService } from '@server/root/modules/admin/admin.service';
import { AdminUserAccessService } from '@server/root/modules/admin/admin-user-access.service';
import { AdminWorkspaceIdeasService } from '@server/root/modules/admin/admin-workspace-ideas.service';
import type { AdminUsersQueryDto } from '@server/root/modules/admin/dto/admin-users-query.dto';
import type { AdminWorkspaceIdeaQueryDto } from '@server/root/modules/admin/dto/admin-workspace-idea-query.dto';
import type { DuplicateChapterDto } from '@server/root/modules/admin/dto/duplicate-chapter.dto';
import type { GenerateSyndicationScheduleDto } from '@server/root/modules/admin/dto/generate-syndication-schedule.dto';
import type { RefundChapterPurchasesDto } from '@server/root/modules/admin/dto/refund-chapter-purchases.dto';
import type { RejectPaymentDto } from '@server/root/modules/admin/dto/reject-payment.dto';
import type { ReviewAuthorAccessDto } from '@server/root/modules/admin/dto/review-author-access.dto';
import type { ScheduleChapterDto } from '@server/root/modules/admin/dto/schedule-chapter.dto';
import type { UpdateUserRoleDto } from '@server/root/modules/admin/dto/update-user-role.dto';
import type { UpdateUserStatusDto } from '@server/root/modules/admin/dto/update-user-status.dto';
import type { UpsertAdminWorkspaceIdeaDto } from '@server/root/modules/admin/dto/upsert-admin-workspace-idea.dto';
import type { UpsertChapterDto } from '@server/root/modules/admin/dto/upsert-chapter.dto';
import type { UpsertCreditPackageDto } from '@server/root/modules/admin/dto/upsert-credit-package.dto';
import type { UpsertLandingSettingsDto } from '@server/root/modules/admin/dto/upsert-landing-settings.dto';
import type { UpsertStoryDto } from '@server/root/modules/admin/dto/upsert-story.dto';
import type { UpsertSubscriptionPlanDto } from '@server/root/modules/admin/dto/upsert-subscription-plan.dto';
import type { UpsertSyndicationDto } from '@server/root/modules/admin/dto/upsert-syndication.dto';
import type { UpsertSyndicationProgressDto } from '@server/root/modules/admin/dto/upsert-syndication-progress.dto';
import type { WalletAdjustmentDto } from '@server/root/modules/admin/dto/wallet-adjustment.dto';
import type { CreateProjectSkillDto } from '@server/root/modules/story-workflow/dto/create-project-skill.dto';
import type {
  AdminGptAccessAction,
  AdminGptContentAction,
  AdminGptFinanceAction,
  AdminGptHandler,
  AdminGptOperationsAction,
  AdminGptReadAction,
} from '@server/root/modules/admin/admin-gpt-action.types';

@Injectable()
export class AdminGptService {
  constructor(
    private readonly admin: AdminService,
    private readonly operationsService: AdminOperationsService,
    private readonly readService: AdminGptReadService,
    private readonly chapters: AdminChapterCopiesService,
    private readonly chapterVersions: AdminChapterVersionsService,
    private readonly aiCredits: AiCreditsService,
    private readonly userAccess: AdminUserAccessService,
    private readonly ideas: AdminWorkspaceIdeasService,
    private readonly landing: AdminLandingSettingsService,
    private readonly adminSkills: AdminSkillsService,
  ) {}

  private readonly readHandlers = {
    dashboard: (request) => this.admin.dashboard(request),
    stories: (request, command) =>
      this.readService.listStories(request, command.payload),
    chapters: (request, command) =>
      this.readService.listChapters(request, command.payload),
    'chapter-detail': (request, command) =>
      this.readService.getChapter(request, this.id(command), command.payload),
    payments: (request, command) =>
      this.readService.listPayments(request, command.payload),
    'ai-credit-payments': (request, command) =>
      this.boundedArray(this.aiCredits.listPaymentsForAdmin(request), command),
    'ai-credit-packages': (request) =>
      this.aiCredits.listPackagesForAdmin(request),
    'credit-packages': (request) =>
      this.operationsService.listCreditPackages(request),
    'subscription-plans': (request) =>
      this.operationsService.listSubscriptionPlans(request),
    transactions: (request, command) =>
      this.readService.listTransactions(request, command.payload),
    users: (request, command) =>
      this.operationsService.listUsers(request, this.gptUsersQuery(command)),
    'author-access-requests': (request, command) =>
      this.boundedArray(this.userAccess.listAuthorRequests(request), command),
    'landing-settings': (request) =>
      this.landing.getAdminLandingSettings(request),
    syndication: (request, command) =>
      this.boundedArray(
        this.operationsService.listSyndication(request),
        command,
      ),
    'syndication-progress': (request, command) =>
      this.boundedArray(
        this.operationsService.listSyndicationProgress(
          request,
          this.optionalString(command.payload.storyId),
        ),
        command,
      ),
    'workspace-ideas': (request, command) =>
      this.boundedArray(
        this.ideas.list(
          request,
          this.payload<AdminWorkspaceIdeaQueryDto>(command),
        ),
        command,
      ),
  } satisfies Record<AdminGptReadAction, AdminGptHandler>;

  private readonly contentHandlers = {
    'create-story': (request, command) =>
      this.admin.createStory(request, this.payload<UpsertStoryDto>(command)),
    'update-story': (request, command) =>
      this.admin.updateStory(
        request,
        this.id(command),
        this.payload<UpsertStoryDto>(command),
      ),
    'create-chapter': (request, command) =>
      this.admin.createChapter(
        request,
        this.payload<UpsertChapterDto>(command),
      ),
    'update-chapter': (request, command) =>
      this.admin.updateChapter(
        request,
        this.id(command),
        this.payload<UpsertChapterDto>(command),
      ),
    'duplicate-chapter': (request, command) =>
      this.chapters.duplicateChapter(
        request,
        this.id(command),
        this.payload<DuplicateChapterDto>(command),
      ),
    'restore-chapter-version': (request, command) =>
      this.chapterVersions.restoreVersion(
        request,
        this.id(command),
        this.secondaryId(command),
      ),
    'publish-chapter': (request, command) =>
      this.admin.publishChapter(request, this.id(command)),
    'schedule-chapter': (request, command) =>
      this.admin.scheduleChapter(
        request,
        this.id(command),
        this.payload<ScheduleChapterDto>(command),
      ),
    'refund-chapter-purchases': (request, command) =>
      this.admin.refundChapterPurchases(
        request,
        this.id(command),
        this.payload<RefundChapterPurchasesDto>(command),
      ),
  } satisfies Record<AdminGptContentAction, AdminGptHandler>;

  private readonly financeHandlers = {
    'confirm-payment': (request, command) =>
      this.admin.confirmPayment(request, this.id(command)),
    'reject-payment': (request, command) =>
      this.admin.rejectPayment(
        request,
        this.id(command),
        this.payload<RejectPaymentDto>(command),
      ),
    'create-ai-credit-package': (request, command) =>
      this.aiCredits.upsertPackageForAdmin(
        request,
        undefined,
        this.payload<UpsertAiCreditPackageDto>(command),
      ),
    'update-ai-credit-package': (request, command) =>
      this.aiCredits.upsertPackageForAdmin(
        request,
        this.id(command),
        this.payload<UpsertAiCreditPackageDto>(command),
      ),
    'confirm-ai-credit-payment': (request, command) =>
      this.aiCredits.confirmPaymentForAdmin(request, this.id(command)),
    'reject-ai-credit-payment': (request, command) =>
      this.aiCredits.rejectPaymentForAdmin(
        request,
        this.id(command),
        this.payload<RejectPaymentDto>(command),
      ),
    'create-credit-package': (request, command) =>
      this.operationsService.upsertCreditPackage(
        request,
        undefined,
        this.payload<UpsertCreditPackageDto>(command),
      ),
    'update-credit-package': (request, command) =>
      this.operationsService.upsertCreditPackage(
        request,
        this.id(command),
        this.payload<UpsertCreditPackageDto>(command),
      ),
    'create-subscription-plan': (request, command) =>
      this.operationsService.upsertSubscriptionPlan(
        request,
        undefined,
        this.payload<UpsertSubscriptionPlanDto>(command),
      ),
    'update-subscription-plan': (request, command) =>
      this.operationsService.upsertSubscriptionPlan(
        request,
        this.id(command),
        this.payload<UpsertSubscriptionPlanDto>(command),
      ),
    'adjust-wallet': (request, command) =>
      this.admin.adjustWallet(
        request,
        this.payload<WalletAdjustmentDto>(command),
      ),
  } satisfies Record<AdminGptFinanceAction, AdminGptHandler>;

  private readonly accessHandlers = {
    'update-user-role': (request, command) =>
      this.userAccess.updateRole(
        request,
        this.id(command),
        this.payload<UpdateUserRoleDto>(command),
      ),
    'update-user-status': (request, command) =>
      this.admin.updateUserStatus(
        request,
        this.id(command),
        this.payload<UpdateUserStatusDto>(command),
      ),
    'review-author-access': (request, command) =>
      this.userAccess.reviewAuthorRequest(
        request,
        this.id(command),
        this.payload<ReviewAuthorAccessDto>(command),
      ),
  } satisfies Record<AdminGptAccessAction, AdminGptHandler>;

  private readonly operationsHandlers = {
    'create-global-skill': (request, command) => {
      const payload = this.payload<
        CreateProjectSkillDto & { projectId?: unknown }
      >(command);
      if (payload.projectId !== undefined && payload.projectId !== null)
        throw new BadRequestException(
          'projectId is not allowed for a GLOBAL skill',
        );
      return this.adminSkills.create(request, {
        ...payload,
        projectId: null,
      });
    },
    'update-landing-settings': (request, command) =>
      this.landing.updateLandingSettings(
        request,
        this.payload<UpsertLandingSettingsDto>(command),
      ),
    'upsert-syndication-progress': (request, command) =>
      this.operationsService.upsertSyndicationProgress(
        request,
        this.payload<UpsertSyndicationProgressDto>(command),
      ),
    'generate-syndication-schedule': (request, command) =>
      this.operationsService.generateSyndicationSchedule(
        request,
        this.payload<GenerateSyndicationScheduleDto>(command),
      ),
    'upsert-syndication': (request, command) =>
      this.operationsService.upsertSyndication(
        request,
        this.payload<UpsertSyndicationDto>(command),
      ),
    'create-workspace-idea': (request, command) =>
      this.ideas.create(
        request,
        this.payload<UpsertAdminWorkspaceIdeaDto>(command),
      ),
    'update-workspace-idea': (request, command) =>
      this.ideas.update(
        request,
        this.id(command),
        this.payload<UpsertAdminWorkspaceIdeaDto>(command),
      ),
    'archive-workspace-idea': (request, command) =>
      this.ideas.archive(request, this.id(command)),
  } satisfies Record<AdminGptOperationsAction, AdminGptHandler>;

  read(request: Request, command: AdminGptCommand) {
    return this.dispatch('read', this.readHandlers, request, command);
  }

  content(request: Request, command: AdminGptCommand) {
    return this.dispatch('content', this.contentHandlers, request, command);
  }

  finance(request: Request, command: AdminGptCommand) {
    return this.dispatch('finance', this.financeHandlers, request, command);
  }

  access(request: Request, command: AdminGptCommand) {
    return this.dispatch('access', this.accessHandlers, request, command);
  }

  operations(request: Request, command: AdminGptCommand) {
    return this.dispatch(
      'operations',
      this.operationsHandlers,
      request,
      command,
    );
  }

  private dispatch(
    group: string,
    handlers: Record<string, AdminGptHandler>,
    request: Request,
    command: AdminGptCommand,
  ): unknown {
    if (!Object.prototype.hasOwnProperty.call(handlers, command.type)) {
      return this.unsupported(group, command.type);
    }
    return handlers[command.type](request, command);
  }

  private async boundedArray(result: unknown, command: AdminGptCommand) {
    const value = await result;
    if (!Array.isArray(value)) return value;

    const { page, pageSize } = this.readService.pagination(command.payload);
    const from = (page - 1) * pageSize;
    return {
      items: value.slice(from, from + pageSize),
      page,
      pageSize,
      total: value.length,
    };
  }

  private gptUsersQuery(command: AdminGptCommand): AdminUsersQueryDto {
    const { page, pageSize } = this.readService.pagination(command.payload);
    return { page, pageSize };
  }

  private payload<T extends object>(command: AdminGptCommand): T {
    if (
      !command.payload ||
      typeof command.payload !== 'object' ||
      Array.isArray(command.payload)
    ) {
      throw new BadRequestException(
        'payload is required for this Admin GPT action',
      );
    }
    return command.payload as T;
  }

  private id(command: AdminGptCommand): string {
    if (!command.id?.trim())
      throw new BadRequestException('id is required for this Admin GPT action');
    return command.id.trim();
  }

  private secondaryId(command: AdminGptCommand): string {
    if (!command.secondaryId?.trim())
      throw new BadRequestException(
        'secondaryId is required for this Admin GPT action',
      );
    return command.secondaryId.trim();
  }

  private optionalString(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  }

  private unsupported(group: string, type: string): never {
    throw new BadRequestException(
      `Unsupported Admin GPT ${group} action: ${type}`,
    );
  }
}
