import { Module } from '@nestjs/common';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { AiCreditsController } from '@server/root/modules/ai/ai-credits.controller';
import { AiCreditsService } from '@server/root/modules/ai/ai-credits.service';
import { AiCreditLedgerService } from '@server/root/modules/ai/ai-credit-ledger.service';
import { AiCreditPaymentsService } from '@server/root/modules/ai/ai-credit-payments.service';
import { AiExecutionService } from '@server/root/modules/ai/ai-execution.service';
import { AiProjectSettingsService } from '@server/root/modules/ai/ai-project-settings.service';
import { AiProviderGatewayService } from '@server/root/modules/ai/ai-provider-gateway.service';

@Module({
  imports: [AuthModule],
  controllers: [AiCreditsController],
  providers: [
    AiCreditLedgerService,
    AiCreditPaymentsService,
    AiExecutionService,
    AiProjectSettingsService,
    AiProviderGatewayService,
    AiCreditsService,
  ],
  exports: [AiCreditsService, AiExecutionService],
})
export class AiModule {}
