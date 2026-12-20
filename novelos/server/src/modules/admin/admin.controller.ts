import {
  Body,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiRequest } from '@server/root/common/decorators/api-request.decorator';
import { V1Controller } from '@server/root/common/decorators/v1-controller.decorator';
import { AdminChapterCopiesService } from '@server/root/modules/admin/admin-chapter-copies.service';
import { AdminChapterVersionsService } from '@server/root/modules/admin/admin-chapter-versions.service';
import { AdminOperationsService } from '@server/root/modules/admin/admin-operations.service';
import { AdminService } from '@server/root/modules/admin/admin.service';
import { AdminUserAccessService } from '@server/root/modules/admin/admin-user-access.service';
import { DuplicateChapterDto } from '@server/root/modules/admin/dto/duplicate-chapter.dto';
import { GenerateSyndicationScheduleDto } from '@server/root/modules/admin/dto/generate-syndication-schedule.dto';
import { RejectPaymentDto } from '@server/root/modules/admin/dto/reject-payment.dto';
import { RefundChapterPurchasesDto } from '@server/root/modules/admin/dto/refund-chapter-purchases.dto';
import { ScheduleChapterDto } from '@server/root/modules/admin/dto/schedule-chapter.dto';
import { UpdateUserStatusDto } from '@server/root/modules/admin/dto/update-user-status.dto';
import { UpdateUserRoleDto } from '@server/root/modules/admin/dto/update-user-role.dto';
import { ReviewAuthorAccessDto } from '@server/root/modules/admin/dto/review-author-access.dto';
import { UpsertChapterDto } from '@server/root/modules/admin/dto/upsert-chapter.dto';
import { UpsertCreditPackageDto } from '@server/root/modules/admin/dto/upsert-credit-package.dto';
import { UpsertSyndicationProgressDto } from '@server/root/modules/admin/dto/upsert-syndication-progress.dto';
import { UpsertSyndicationDto } from '@server/root/modules/admin/dto/upsert-syndication.dto';
import { UpsertSubscriptionPlanDto } from '@server/root/modules/admin/dto/upsert-subscription-plan.dto';
import { UpsertStoryDto } from '@server/root/modules/admin/dto/upsert-story.dto';
import { WalletAdjustmentDto } from '@server/root/modules/admin/dto/wallet-adjustment.dto';
import { ApiRoles } from '@server/root/common/decorators/api-access.decorator';
import { AiCreditsService } from '@server/root/modules/ai/ai-credits.service';
import { UpsertAiCreditPackageDto } from '@server/root/modules/ai/dto/upsert-ai-credit-package.dto';
import { UpsertLandingSettingsDto } from '@server/root/modules/admin/dto/upsert-landing-settings.dto';
import { AdminLandingSettingsService } from '@server/root/modules/admin/admin-landing-settings.service';
import { AdminUsersQueryDto } from '@server/root/modules/admin/dto/admin-users-query.dto';
import { CreateTestUserDto } from '@server/root/modules/admin/dto/create-test-user.dto';
import { ProtectedInternals } from '@server/root/common/decorators/admin-gpt-access.decorator';

@ApiRoles('admin')
@V1Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly adminOperationsService: AdminOperationsService,
    private readonly adminChapterCopiesService: AdminChapterCopiesService,
    private readonly adminChapterVersionsService: AdminChapterVersionsService,
    private readonly adminUserAccess: AdminUserAccessService,
    private readonly aiCredits: AiCreditsService,
    private readonly landingSettings: AdminLandingSettingsService,
  ) {}

  @Get('dashboard')
  dashboard(@ApiRequest() request: Request) {
    return this.adminService.dashboard(request);
  }

  @Get('stories')
  listStories(@ApiRequest() request: Request) {
    return this.adminOperationsService.listStories(request);
  }

  @Post('stories')
  createStory(@ApiRequest() request: Request, @Body() dto: UpsertStoryDto) {
    return this.adminService.createStory(request, dto);
  }

  @Patch('stories/:id')
  updateStory(
    @ApiRequest() request: Request,
    @Param('id') id: string,
    @Body() dto: UpsertStoryDto,
  ) {
    return this.adminService.updateStory(request, id, dto);
  }

  @Get('chapters')
  listChapters(@ApiRequest() request: Request) {
    return this.adminOperationsService.listChapters(request);
  }

  @Post('chapters')
  createChapter(@ApiRequest() request: Request, @Body() dto: UpsertChapterDto) {
    return this.adminService.createChapter(request, dto);
  }

  @Patch('chapters/:id')
  updateChapter(
    @ApiRequest() request: Request,
    @Param('id') id: string,
    @Body() dto: UpsertChapterDto,
  ) {
    return this.adminService.updateChapter(request, id, dto);
  }

  @Post('chapters/:id/duplicate')
  duplicateChapter(
    @ApiRequest() request: Request,
    @Param('id') id: string,
    @Body() dto: DuplicateChapterDto,
  ) {
    return this.adminChapterCopiesService.duplicateChapter(request, id, dto);
  }

  @Get('chapters/:id/versions')
  listChapterVersions(@ApiRequest() request: Request, @Param('id') id: string) {
    return this.adminChapterVersionsService.listVersions(request, id);
  }

  @Post('chapters/:id/versions/:version/restore')
  restoreChapterVersion(
    @ApiRequest() request: Request,
    @Param('id') id: string,
    @Param('version') version: string,
  ) {
    return this.adminChapterVersionsService.restoreVersion(
      request,
      id,
      version,
    );
  }

  @Get('chapters/:id/export-markdown')
  exportChapterMarkdown(
    @ApiRequest() request: Request,
    @Param('id') id: string,
  ) {
    return this.adminChapterVersionsService.exportMarkdown(request, id);
  }

  @Get('chapters/:id/export-pdf')
  exportChapterPdf(@ApiRequest() request: Request, @Param('id') id: string) {
    return this.adminChapterVersionsService.exportPdf(request, id);
  }

  @Post('chapters/:id/publish')
  publishChapter(@ApiRequest() request: Request, @Param('id') id: string) {
    return this.adminService.publishChapter(request, id);
  }

  @Post('chapters/:id/schedule')
  scheduleChapter(
    @ApiRequest() request: Request,
    @Param('id') id: string,
    @Body() dto: ScheduleChapterDto,
  ) {
    return this.adminService.scheduleChapter(request, id, dto);
  }

  @Post('chapters/:id/refund-purchases')
  refundChapterPurchases(
    @ApiRequest() request: Request,
    @Param('id') id: string,
    @Body() dto: RefundChapterPurchasesDto,
  ) {
    return this.adminService.refundChapterPurchases(request, id, dto);
  }

  @Post('payments/:id/confirm')
  confirmPayment(@ApiRequest() request: Request, @Param('id') id: string) {
    return this.adminService.confirmPayment(request, id);
  }

  @Post('payments/:id/reject')
  rejectPayment(
    @ApiRequest() request: Request,
    @Param('id') id: string,
    @Body() dto: RejectPaymentDto,
  ) {
    return this.adminService.rejectPayment(request, id, dto);
  }

  @Get('payments')
  listPayments(@ApiRequest() request: Request) {
    return this.adminOperationsService.listPayments(request);
  }

  @Get('ai-credit-payments')
  listAiCreditPayments(@ApiRequest() request: Request) {
    return this.aiCredits.listPaymentsForAdmin(request);
  }

  @Get('ai-credit-packages')
  listAiCreditPackages(@ApiRequest() request: Request) {
    return this.aiCredits.listPackagesForAdmin(request);
  }

  @Post('ai-credit-packages')
  createAiCreditPackage(
    @ApiRequest() request: Request,
    @Body() dto: UpsertAiCreditPackageDto,
  ) {
    return this.aiCredits.upsertPackageForAdmin(request, undefined, dto);
  }

  @Patch('ai-credit-packages/:id')
  updateAiCreditPackage(
    @ApiRequest() request: Request,
    @Param('id') id: string,
    @Body() dto: UpsertAiCreditPackageDto,
  ) {
    return this.aiCredits.upsertPackageForAdmin(request, id, dto);
  }

  @Post('ai-credit-payments/:id/confirm')
  confirmAiCreditPayment(
    @ApiRequest() request: Request,
    @Param('id') id: string,
  ) {
    return this.aiCredits.confirmPaymentForAdmin(request, id);
  }

  @Post('ai-credit-payments/:id/reject')
  rejectAiCreditPayment(
    @ApiRequest() request: Request,
    @Param('id') id: string,
    @Body() dto: RejectPaymentDto,
  ) {
    return this.aiCredits.rejectPaymentForAdmin(request, id, dto);
  }

  @Get('credit-packages')
  listCreditPackages(@ApiRequest() request: Request) {
    return this.adminOperationsService.listCreditPackages(request);
  }

  @Post('credit-packages')
  createCreditPackage(
    @ApiRequest() request: Request,
    @Body() dto: UpsertCreditPackageDto,
  ) {
    return this.adminOperationsService.upsertCreditPackage(
      request,
      undefined,
      dto,
    );
  }

  @Patch('credit-packages/:id')
  updateCreditPackage(
    @ApiRequest() request: Request,
    @Param('id') id: string,
    @Body() dto: UpsertCreditPackageDto,
  ) {
    return this.adminOperationsService.upsertCreditPackage(request, id, dto);
  }

  @Get('subscription-plans')
  listSubscriptionPlans(@ApiRequest() request: Request) {
    return this.adminOperationsService.listSubscriptionPlans(request);
  }

  @Post('subscription-plans')
  createSubscriptionPlan(
    @ApiRequest() request: Request,
    @Body() dto: UpsertSubscriptionPlanDto,
  ) {
    return this.adminOperationsService.upsertSubscriptionPlan(
      request,
      undefined,
      dto,
    );
  }

  @Patch('subscription-plans/:id')
  updateSubscriptionPlan(
    @ApiRequest() request: Request,
    @Param('id') id: string,
    @Body() dto: UpsertSubscriptionPlanDto,
  ) {
    return this.adminOperationsService.upsertSubscriptionPlan(request, id, dto);
  }

  @Post('wallet-adjustment')
  adjustWallet(
    @ApiRequest() request: Request,
    @Body() dto: WalletAdjustmentDto,
  ) {
    return this.adminService.adjustWallet(request, dto);
  }

  @Get('transactions')
  listTransactions(@ApiRequest() request: Request) {
    return this.adminService.listTransactions(request);
  }

  @Get('audit-logs')
  @ProtectedInternals()
  listAuditLogs(@ApiRequest() request: Request) {
    return this.adminOperationsService.listAuditLogs(request);
  }

  @Get('users')
  listUsers(
    @ApiRequest() request: Request,
    @Query() query: AdminUsersQueryDto,
  ) {
    return this.adminOperationsService.listUsers(request, query);
  }

  @Post('users/test')
  createTestUser(
    @ApiRequest() request: Request,
    @Body() dto: CreateTestUserDto,
  ) {
    return this.adminUserAccess.createTestUser(request, dto);
  }

  @Get('landing-settings')
  getLandingSettings(@ApiRequest() request: Request) {
    return this.landingSettings.getAdminLandingSettings(request);
  }

  @Patch('landing-settings')
  updateLandingSettings(
    @ApiRequest() request: Request,
    @Body() dto: UpsertLandingSettingsDto,
  ) {
    return this.landingSettings.updateLandingSettings(request, dto);
  }

  @Patch('users/:id/role')
  updateUserRole(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) userId: string,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.adminUserAccess.updateRole(request, userId, dto);
  }

  @Get('author-access-requests')
  listAuthorAccessRequests(@ApiRequest() request: Request) {
    return this.adminUserAccess.listAuthorRequests(request);
  }

  @Post('author-access-requests/:id/review')
  reviewAuthorAccessRequest(
    @ApiRequest() request: Request,
    @Param('id', new ParseUUIDPipe({ version: '4' })) requestId: string,
    @Body() dto: ReviewAuthorAccessDto,
  ) {
    return this.adminUserAccess.reviewAuthorRequest(request, requestId, dto);
  }

  @Get('syndication')
  listSyndication(@ApiRequest() request: Request) {
    return this.adminOperationsService.listSyndication(request);
  }

  @Get('syndication/progress')
  listSyndicationProgress(
    @ApiRequest() request: Request,
    @Query('storyId') storyId?: string,
  ) {
    return this.adminOperationsService.listSyndicationProgress(
      request,
      storyId,
    );
  }

  @Post('syndication/progress')
  upsertSyndicationProgress(
    @ApiRequest() request: Request,
    @Body() dto: UpsertSyndicationProgressDto,
  ) {
    return this.adminOperationsService.upsertSyndicationProgress(request, dto);
  }

  @Post('syndication/schedule')
  generateSyndicationSchedule(
    @ApiRequest() request: Request,
    @Body() dto: GenerateSyndicationScheduleDto,
  ) {
    return this.adminOperationsService.generateSyndicationSchedule(
      request,
      dto,
    );
  }

  @Post('syndication')
  upsertSyndication(
    @ApiRequest() request: Request,
    @Body() dto: UpsertSyndicationDto,
  ) {
    return this.adminOperationsService.upsertSyndication(request, dto);
  }

  @Patch('users/:id/status')
  updateUserStatus(
    @ApiRequest() request: Request,
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.adminService.updateUserStatus(request, id, dto);
  }
}
