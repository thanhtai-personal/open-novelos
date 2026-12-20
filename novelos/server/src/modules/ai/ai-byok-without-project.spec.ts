import { BadRequestException } from '@nestjs/common';
import { AiCreditsService } from '@server/root/modules/ai/ai-credits.service';
import { AiCreditLedgerService } from '@server/root/modules/ai/ai-credit-ledger.service';
import { AiCreditPaymentsService } from '@server/root/modules/ai/ai-credit-payments.service';
import { AiExecutionService } from '@server/root/modules/ai/ai-execution.service';
import { AiProjectSettingsService } from '@server/root/modules/ai/ai-project-settings.service';
import { AiProviderGatewayService } from '@server/root/modules/ai/ai-provider-gateway.service';

function createService(
  auth: Record<string, unknown>,
  config: Record<string, unknown>,
  supabase = {},
) {
  const ledger = new AiCreditLedgerService(
    auth as never,
    config as never,
    supabase as never,
  );
  const payments = new AiCreditPaymentsService(
    auth as never,
    config as never,
    supabase as never,
  );
  const projectSettings = new AiProjectSettingsService(
    auth as never,
    config as never,
    supabase as never,
    {} as never,
  );
  const providerGateway = new AiProviderGatewayService(config as never);
  const execution = new AiExecutionService(
    auth as never,
    config as never,
    ledger,
    projectSettings,
    providerGateway,
  );
  return {
    service: new AiCreditsService(ledger, payments, projectSettings, execution),
    providerGateway,
  };
}

describe('AI BYOK chat project scope', () => {
  it('allows an authenticated author to use BYOK without a Cloud project', async () => {
    const auth = {
      requireAuthor: jest
        .fn()
        .mockResolvedValue({ id: 'author-1', role: 'editor' }),
    };
    const config = { aiMaxOutputTokens: 1000, aiMaxConcurrentPerUser: 2 };
    const { service, providerGateway } = createService(auth, config);
    jest.spyOn(providerGateway, 'call').mockResolvedValue({ content: 'Ready' });

    const result = await service.execute({ headers: {} } as never, {
      requestId: 'request-123',
      provider: 'openai',
      mode: 'byok',
      model: 'gpt-5.6',
      message: 'Help me plan this scene.',
      apiKey: 'session-only-key',
      platformTermsAccepted: false,
    });

    expect(auth.requireAuthor).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      content: 'Ready',
      debitCredits: 0,
      mode: 'byok',
    });
  });

  it('requires a project before reserving platform credits', async () => {
    const auth = { requireAuthor: jest.fn(), requireUser: jest.fn() };
    const { service } = createService(auth, {});

    await expect(
      service.execute({ headers: {} } as never, {
        requestId: 'request-456',
        provider: 'openai',
        mode: 'platform_credits',
        model: 'gpt-5.6',
        message: 'Plan this scene.',
        platformTermsAccepted: true,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(auth.requireAuthor).not.toHaveBeenCalled();
  });
});
