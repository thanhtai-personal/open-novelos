export type AiProvider =
  | 'ollama'
  | 'openai'
  | 'anthropic'
  | 'openai_compatible';

export type AiExecutionMode = 'ollama_local' | 'byok' | 'platform_credits';

export type AiExecutionAuthorization = {
  debitCredits: number;
  mode: AiExecutionMode;
};

export type AiExecutionInput = {
  availableCredits: number;
  estimatedCredits: number;
  hasApiKey: boolean;
  mode: AiExecutionMode;
  platformTermsAccepted?: boolean;
  provider: AiProvider;
};

export function normalizeAiCompatibleEndpoint(
  value: string,
  allowedHosts: ReadonlySet<string>,
): string {
  const trimmed = value.trim();
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error('AI_ENDPOINT_INVALID');
  }

  const hostname = url.hostname.toLowerCase();
  const normalizedAllowedHosts = new Set(
    [...allowedHosts].map((host) => host.trim().toLowerCase()).filter(Boolean),
  );
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new Error('AI_ENDPOINT_NOT_ALLOWED');
  }
  if (url.port && url.port !== '443') {
    throw new Error('AI_ENDPOINT_PORT_NOT_ALLOWED');
  }
  if (!normalizedAllowedHosts.has(hostname)) {
    throw new Error('AI_ENDPOINT_HOST_NOT_ALLOWED');
  }
  if (!url.pathname.endsWith('/chat/completions')) {
    url.pathname = `${url.pathname.replace(/\/$/, '')}/chat/completions`;
  }
  url.hash = '';
  return url.toString();
}
export function authorizeAiExecution(
  input: AiExecutionInput,
): AiExecutionAuthorization {
  const localProvider = input.provider === 'ollama';
  const localMode = input.mode === 'ollama_local';
  if (localProvider !== localMode) {
    throw new Error('AI_MODE_PROVIDER_MISMATCH');
  }

  if (input.mode === 'ollama_local') {
    return { debitCredits: 0, mode: input.mode };
  }

  if (input.mode === 'byok') {
    if (!input.hasApiKey) throw new Error('AI_BYOK_KEY_REQUIRED');
    return { debitCredits: 0, mode: input.mode };
  }

  if (input.provider === 'openai_compatible') {
    throw new Error('AI_PLATFORM_PROVIDER_UNSUPPORTED');
  }

  if (input.platformTermsAccepted !== true) {
    throw new Error('AI_PLATFORM_TERMS_REQUIRED');
  }
  if (
    !Number.isInteger(input.estimatedCredits) ||
    input.estimatedCredits <= 0
  ) {
    throw new Error('AI_CREDIT_ESTIMATE_REQUIRED');
  }
  if (input.availableCredits < input.estimatedCredits) {
    throw new Error('AI_INSUFFICIENT_CREDIT');
  }
  return {
    debitCredits: input.estimatedCredits,
    mode: input.mode,
  };
}
