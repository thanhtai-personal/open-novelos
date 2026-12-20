import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import type { RejectPaymentDto } from '@server/root/modules/admin/dto/reject-payment.dto';
import { AiCreditLedgerService } from '@server/root/modules/ai/ai-credit-ledger.service';
import { AiCreditPaymentsService } from '@server/root/modules/ai/ai-credit-payments.service';
import { AiExecutionService } from '@server/root/modules/ai/ai-execution.service';
import { AiProjectSettingsService } from '@server/root/modules/ai/ai-project-settings.service';
import type { AcceptAiPlatformTermsDto } from '@server/root/modules/ai/dto/accept-ai-platform-terms.dto';
import type { CreateAiCreditPaymentDto } from '@server/root/modules/ai/dto/create-ai-credit-payment.dto';
import type { ExecuteAiDto } from '@server/root/modules/ai/dto/execute-ai.dto';
import type { UpsertAiCreditPackageDto } from '@server/root/modules/ai/dto/upsert-ai-credit-package.dto';
import type { UpsertAiProjectCredentialDto } from '@server/root/modules/ai/dto/upsert-ai-project-credential.dto';

export {
  AI_PLATFORM_TERMS_VERSION,
  calculateActualAiCredits,
  estimateAiCredits,
} from '@server/root/modules/ai/ai-credit-policy';

@Injectable()
export class AiCreditsService {
  constructor(
    private readonly ledger: AiCreditLedgerService,
    private readonly payments: AiCreditPaymentsService,
    private readonly projectSettings: AiProjectSettingsService,
    private readonly execution: AiExecutionService,
  ) {}

  getAccount(request: Request) {
    return this.ledger.getAccount(request);
  }

  listPackages() {
    return this.ledger.listPackages();
  }

  listPackagesForAdmin(request: Request) {
    return this.ledger.listPackagesForAdmin(request);
  }

  getPlatformStatus() {
    return this.ledger.getPlatformStatus();
  }

  listTransactions(request: Request) {
    return this.ledger.listTransactions(request);
  }

  acceptTerms(request: Request, dto: AcceptAiPlatformTermsDto) {
    return this.ledger.acceptTerms(request, dto);
  }

  execute(request: Request, dto: ExecuteAiDto) {
    return this.execution.execute(request, dto);
  }

  createPayment(request: Request, dto: CreateAiCreditPaymentDto) {
    return this.payments.createPayment(request, dto);
  }

  submitPayment(request: Request, orderCode: string) {
    return this.payments.submitPayment(request, orderCode);
  }

  getPayment(request: Request, orderCode: string) {
    return this.payments.getPayment(request, orderCode);
  }

  listPaymentsForAdmin(request: Request) {
    return this.payments.listPaymentsForAdmin(request);
  }

  upsertPackageForAdmin(
    request: Request,
    packageId: string | undefined,
    dto: UpsertAiCreditPackageDto,
  ) {
    return this.payments.upsertPackageForAdmin(request, packageId, dto);
  }

  confirmPaymentForAdmin(request: Request, paymentId: string) {
    return this.payments.confirmPaymentForAdmin(request, paymentId);
  }

  rejectPaymentForAdmin(
    request: Request,
    paymentId: string,
    dto: RejectPaymentDto,
  ) {
    return this.payments.rejectPaymentForAdmin(request, paymentId, dto);
  }

  reserveCredits(
    userId: string,
    input: Parameters<AiCreditLedgerService['reserveCredits']>[1],
  ) {
    return this.ledger.reserveCredits(userId, input);
  }

  settleUsage(input: Parameters<AiCreditLedgerService['settleUsage']>[0]) {
    return this.ledger.settleUsage(input);
  }

  getProjectCredentialStatus(request: Request, projectId: string) {
    return this.projectSettings.getProjectCredentialStatus(request, projectId);
  }

  upsertProjectCredential(
    request: Request,
    projectId: string,
    provider: string,
    dto: UpsertAiProjectCredentialDto,
  ) {
    return this.projectSettings.upsertProjectCredential(
      request,
      projectId,
      provider,
      dto,
    );
  }

  deleteProjectCredential(
    request: Request,
    projectId: string,
    provider: string,
  ) {
    return this.projectSettings.deleteProjectCredential(
      request,
      projectId,
      provider,
    );
  }
}
