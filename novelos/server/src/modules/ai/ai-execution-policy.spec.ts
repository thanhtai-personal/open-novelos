import {
  authorizeAiExecution,
  normalizeAiCompatibleEndpoint,
} from '@server/root/modules/ai/ai-execution-policy';
import {
  calculateActualAiCredits,
  estimateAiCredits,
} from '@server/root/modules/ai/ai-credits.service';

describe('AI execution policy', () => {
  it('keeps local Ollama free and does not require a credit balance', () => {
    expect(
      authorizeAiExecution({
        provider: 'ollama',
        mode: 'ollama_local',
        hasApiKey: false,
        availableCredits: 0,
        estimatedCredits: 0,
      }),
    ).toEqual({ debitCredits: 0, mode: 'ollama_local' });
  });

  it('allows remote BYOK without platform credit', () => {
    expect(
      authorizeAiExecution({
        provider: 'openai',
        mode: 'byok',
        hasApiKey: true,
        availableCredits: 0,
        estimatedCredits: 0,
      }),
    ).toEqual({ debitCredits: 0, mode: 'byok' });
  });

  it('rejects remote BYOK without a key', () => {
    expect(() =>
      authorizeAiExecution({
        provider: 'anthropic',
        mode: 'byok',
        hasApiKey: false,
        availableCredits: 100,
        estimatedCredits: 10,
      }),
    ).toThrow('AI_BYOK_KEY_REQUIRED');
  });

  it('requires and reserves enough platform credits for remote AI', () => {
    expect(
      authorizeAiExecution({
        provider: 'openai',
        mode: 'platform_credits',
        hasApiKey: false,
        availableCredits: 100,
        estimatedCredits: 40,
        platformTermsAccepted: true,
      }),
    ).toEqual({ debitCredits: 40, mode: 'platform_credits' });
  });

  it('rejects platform AI when the balance is insufficient', () => {
    expect(() =>
      authorizeAiExecution({
        provider: 'openai',
        mode: 'platform_credits',
        hasApiKey: false,
        availableCredits: 39,
        estimatedCredits: 40,
        platformTermsAccepted: true,
      }),
    ).toThrow('AI_INSUFFICIENT_CREDIT');
  });

  it('requires beta terms acknowledgement for platform AI', () => {
    expect(() =>
      authorizeAiExecution({
        provider: 'openai',
        mode: 'platform_credits',
        hasApiKey: false,
        availableCredits: 100,
        estimatedCredits: 40,
        platformTermsAccepted: false,
      }),
    ).toThrow('AI_PLATFORM_TERMS_REQUIRED');
  });

  it('keeps arbitrary OpenAI-compatible endpoints BYOK-only', () => {
    expect(() =>
      authorizeAiExecution({
        provider: 'openai_compatible',
        mode: 'platform_credits',
        hasApiKey: false,
        availableCredits: 100,
        estimatedCredits: 10,
        platformTermsAccepted: true,
      }),
    ).toThrow('AI_PLATFORM_PROVIDER_UNSUPPORTED');
  });

  it('rejects remote providers disguised as local Ollama', () => {
    expect(() =>
      authorizeAiExecution({
        provider: 'openai',
        mode: 'ollama_local',
        hasApiKey: false,
        availableCredits: 100,
        estimatedCredits: 0,
      }),
    ).toThrow('AI_MODE_PROVIDER_MISMATCH');
  });
});

describe('compatible AI endpoint policy', () => {
  it('requires an explicitly allowlisted HTTPS host for compatible providers', () => {
    expect(
      normalizeAiCompatibleEndpoint(
        'https://ai.example.com/v1',
        new Set(['ai.example.com']),
      ),
    ).toBe('https://ai.example.com/v1/chat/completions');
    expect(() =>
      normalizeAiCompatibleEndpoint('https://ai.example.com/v1', new Set()),
    ).toThrow('AI_ENDPOINT_HOST_NOT_ALLOWED');
    expect(() =>
      normalizeAiCompatibleEndpoint(
        'https://ai.example.com:8443/v1',
        new Set(['ai.example.com']),
      ),
    ).toThrow('AI_ENDPOINT_PORT_NOT_ALLOWED');
  });

  it('estimates at least one credit from the request payload', () => {
    expect(estimateAiCredits('small request')).toBe(1);
    expect(estimateAiCredits('x'.repeat(4001))).toBe(2);
  });

  it('settles from complete provider usage and falls back to the reservation', () => {
    expect(calculateActualAiCredits(750, 1, 10)).toBe(2);
    expect(calculateActualAiCredits(undefined, 1, 10)).toBe(10);
  });
});
