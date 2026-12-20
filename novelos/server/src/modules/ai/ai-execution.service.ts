import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { authorizeAiExecution } from '@server/root/modules/ai/ai-execution-policy';
import {
  calculateActualAiCredits,
  estimateAiCredits,
} from '@server/root/modules/ai/ai-credit-policy';
import { AiCreditLedgerService } from '@server/root/modules/ai/ai-credit-ledger.service';
import { AiProviderGatewayService } from '@server/root/modules/ai/ai-provider-gateway.service';
import {
  AiProjectSettingsService,
  isAiCredentialProvider,
} from '@server/root/modules/ai/ai-project-settings.service';
import type { ExecuteAiDto } from '@server/root/modules/ai/dto/execute-ai.dto';

@Injectable()
export class AiExecutionService {
  private readonly activeExecutions = new Map<string, number>();

  constructor(
    private readonly auth: AuthService,
    private readonly config: AppConfigService,
    private readonly ledger: AiCreditLedgerService,
    private readonly projectSettings: AiProjectSettingsService,
    private readonly providerGateway: AiProviderGatewayService,
  ) {}

  async execute(request: Request, dto: ExecuteAiDto) {
    if (dto.mode === 'platform_credits' && !dto.projectId) {
      throw new BadRequestException('AI_PROJECT_REQUIRED_FOR_PLATFORM_CREDITS');
    }
    const user = dto.projectId
      ? (await this.projectSettings.assertProjectAccess(request, dto.projectId))
          .user
      : await this.auth.requireAuthor(request);
    if (
      dto.mode === 'platform_credits' &&
      !this.ledger.getPlatformStatus().enabled
    ) {
      throw new BadRequestException('AI_PLATFORM_CREDITS_DISABLED');
    }
    const apiKey =
      dto.mode === 'byok'
        ? dto.apiKey?.trim() ||
          (dto.projectId && isAiCredentialProvider(dto.provider)
            ? await this.projectSettings.getSavedProjectCredential(
                dto.projectId,
                dto.provider,
              )
            : undefined)
        : this.platformApiKey(dto.provider);
    if (dto.mode === 'platform_credits' && !apiKey) {
      throw new BadRequestException('AI_PLATFORM_PROVIDER_NOT_CONFIGURED');
    }
    const estimatedCredits = estimateAiCredits(
      dto.message,
      [dto.context, dto.history].filter(Boolean).join('\n'),
      this.config.aiMaxOutputTokens,
    );
    const account =
      dto.mode === 'platform_credits'
        ? await this.ledger.getAccount(request)
        : null;
    try {
      authorizeAiExecution({
        availableCredits: account?.balance ?? 0,
        estimatedCredits,
        hasApiKey: Boolean(apiKey),
        mode: dto.mode,
        platformTermsAccepted: dto.platformTermsAccepted,
        provider: dto.provider,
      });
    } catch (error) {
      throw new BadRequestException(
        error instanceof Error ? error.message : 'AI_EXECUTION_NOT_ALLOWED',
      );
    }

    let usageId: string | null = null;
    const releaseExecution = this.acquireExecutionSlot(user.id);
    try {
      if (dto.mode === 'platform_credits') {
        const reservation = (await this.ledger.reserveCredits(user.id, {
          projectId: dto.projectId!,
          requestId: dto.requestId,
          provider: dto.provider,
          model: dto.model.trim(),
          estimatedCredits,
          dailyCreditLimit: this.config.aiDailyCreditLimit,
        })) as { usageId?: string } | null;
        usageId = reservation?.usageId ?? null;
      }

      const result = await this.providerGateway.call({
        apiKey: apiKey!,
        context: dto.context,
        history: dto.history,
        endpoint: dto.endpoint,
        message: dto.message,
        model: dto.model.trim(),
        provider: dto.provider,
        maxOutputTokens: this.config.aiMaxOutputTokens,
      });
      const actualCredits = calculateActualAiCredits(
        result.inputTokens,
        result.outputTokens,
        estimatedCredits,
      );
      if (usageId) {
        await this.ledger.settleUsage({
          usageId,
          actualCredits,
          inputTokens: result.inputTokens,
          outputTokens: result.outputTokens,
          status: 'completed',
        });
      }
      return {
        content: result.content,
        debitCredits: dto.mode === 'platform_credits' ? actualCredits : 0,
        estimatedCredits,
        mode: dto.mode,
        provider: dto.provider,
        model: dto.model.trim(),
      };
    } catch (error) {
      if (usageId) {
        await this.ledger
          .settleUsage({
            usageId,
            actualCredits: 0,
            status: 'failed',
            errorCode: 'AI_PROVIDER_REQUEST_FAILED',
          })
          .catch(() => undefined);
      }
      throw new BadRequestException(
        error instanceof Error ? error.message : 'AI_PROVIDER_REQUEST_FAILED',
      );
    } finally {
      releaseExecution();
    }
  }

  private acquireExecutionSlot(userId: string) {
    const active = this.activeExecutions.get(userId) ?? 0;
    if (active >= this.config.aiMaxConcurrentPerUser) {
      throw new HttpException(
        'AI_CONCURRENCY_LIMIT_EXCEEDED',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    this.activeExecutions.set(userId, active + 1);
    return () => {
      const remaining = (this.activeExecutions.get(userId) ?? 1) - 1;
      if (remaining > 0) this.activeExecutions.set(userId, remaining);
      else this.activeExecutions.delete(userId);
    };
  }

  private platformApiKey(provider: ExecuteAiDto['provider']) {
    if (provider === 'openai') return this.config.aiPlatformOpenAiApiKey;
    if (provider === 'anthropic') return this.config.aiPlatformAnthropicApiKey;
    return null;
  }
}
