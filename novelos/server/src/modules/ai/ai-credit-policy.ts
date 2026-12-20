import type { AppConfigService } from '@server/root/common/config/app-config.service';

export const AI_PLATFORM_TERMS_VERSION = 'ai-platform-beta-v1';

export function getAiPlatformStatus(config: AppConfigService) {
  const providers = [
    config.aiPlatformOpenAiApiKey ? 'openai' : null,
    config.aiPlatformAnthropicApiKey ? 'anthropic' : null,
  ].filter((provider): provider is 'openai' | 'anthropic' => Boolean(provider));
  return {
    enabled: providers.length > 0,
    providers,
    termsVersion: AI_PLATFORM_TERMS_VERSION,
  };
}

export function estimateAiCredits(
  message: string,
  context?: string,
  maxOutputTokens = 0,
) {
  const inputCredits = Math.ceil(
    (message.length + (context?.length ?? 0)) / 3000,
  );
  const outputCredits = Math.ceil(maxOutputTokens / 750);
  return Math.max(1, inputCredits + outputCredits);
}

export function calculateActualAiCredits(
  inputTokens: number | undefined,
  outputTokens: number | undefined,
  reservedCredits: number,
) {
  if (
    Number.isInteger(inputTokens) &&
    inputTokens! >= 0 &&
    Number.isInteger(outputTokens) &&
    outputTokens! >= 0
  ) {
    return Math.max(1, Math.ceil((inputTokens! + outputTokens!) / 750));
  }
  return reservedCredits;
}
