import { Injectable } from '@nestjs/common';
import { resolveSupabaseTargetConfig } from '@server/root/common/config/supabase-target';

const NOVELOS_PROD_API_BASE_URL =
  process.env.NOVELOS_API_BASE_URL ?? 'https://example.com';
const NOVELOS_STUDIO_WEB_BASE_URL = process.env.NOVELOS_WEB_BASE_URL ?? '';
const DEFAULT_DEV_PORT = 3056;
const MCP_CLIENT_ORIGINS = [
  'https://chatgpt.com',
  'https://platform.openai.com',
  'https://openai.com',
  'https://grok.com',
  'https://console.x.ai',
  'https://claude.ai',
  'https://claude.com',
];
const DEFAULT_PRODUCTION_CORS_ORIGINS = [...MCP_CLIENT_ORIGINS];

function sanitizeText(value: string | undefined | null): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function isLoopbackUrl(value: string): boolean {
  try {
    const host = new URL(value).hostname.replace(/^\[|\]$/gu, '');
    return (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host === '::1' ||
      host === '0.0.0.0' ||
      /^127\./u.test(host)
    );
  } catch {
    return false;
  }
}

// Public NovelOS Studio origin used for author-facing links (Author Hub
// "Open Studio", OAuth policy/terms URLs, OAuth callback redirects).
// In production a loopback value can never be reachable by authors, so it is
// skipped in favour of the next configured value or the Studio default.
function resolveWebBaseUrl(isProduction: boolean): string {
  const keys = [
    'NOVELOS_WEB_BASE_URL',
    'WEB_BASE_URL',
    'PUBLIC_SITE_ORIGIN',
    'VITE_PUBLIC_SITE_ORIGIN',
  ];
  for (const key of keys) {
    const value = sanitizeText(process.env[key]);
    if (!value) continue;
    if (isProduction && isLoopbackUrl(value)) {
      console.warn(
        `[config] Ignoring loopback ${key}=${value} in production; set it to the public NovelOS Studio URL.`,
      );
      continue;
    }
    return value;
  }
  return NOVELOS_STUDIO_WEB_BASE_URL;
}

function parseInteger(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

function parseNonNegativeInteger(
  value: string | undefined,
  fallback: number,
): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return parsed;
}

function parseHostAllowlist(value: string | undefined): string[] {
  if (!value) return [];
  return Array.from(
    new Set(
      value
        .split(',')
        .map((entry) => entry.trim().toLowerCase())
        .filter((entry) => /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(entry)),
    ),
  );
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (!value) return fallback;
  const normalized = value.trim().toLowerCase();
  if (!normalized) return fallback;
  if (['1', 'true', 'yes', 'on'].includes(normalized)) return true;
  if (['0', 'false', 'no', 'off'].includes(normalized)) return false;
  return fallback;
}

function normalizePathSegment(
  value: string | undefined,
  fallback: string,
): string {
  const raw = sanitizeText(value);
  if (!raw) return fallback;
  const normalized = raw.replace(/^\/+/, '').replace(/\/+$/, '');
  return normalized.length > 0 ? normalized : fallback;
}

function isPrivateIpv4Host(hostname: string): boolean {
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) return false;

  const octets = hostname.split('.').map((entry) => Number(entry));
  if (octets.some((entry) => entry < 0 || entry > 255)) return false;

  const [first, second] = octets;
  if (first === 10) return true;
  if (first === 127) return true;
  if (first === 192 && second === 168) return true;
  if (first === 172 && second >= 16 && second <= 31) return true;
  return false;
}

function isLocalHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  if (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1'
  ) {
    return true;
  }
  return isPrivateIpv4Host(normalized);
}

function normalizeCorsOriginEntry(value: string): string | null {
  const raw = sanitizeText(value);
  if (!raw) return null;
  if (raw === '*') return raw;

  const collapsedScheme = raw.replace(/^(https?:\/\/)+/i, (matchedPrefix) => {
    return matchedPrefix.toLowerCase().includes('https://')
      ? 'https://'
      : 'http://';
  });

  let candidate = collapsedScheme;
  if (!/^https?:\/\//i.test(candidate)) {
    const hostCandidate = candidate.split('/')[0]?.split(':')[0] ?? '';
    const protocol = isLocalHostname(hostCandidate) ? 'http://' : 'https://';
    candidate = `${protocol}${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (!hostname) return null;
    const port = parsed.port ? `:${parsed.port}` : '';
    return `${parsed.protocol}//${hostname}${port}`;
  } catch {
    return null;
  }
}

function parseCorsAllowedOrigins(value: string | undefined | null): string[] {
  if (!value) return [];
  const normalizedOrigins = value
    .split(',')
    .map((entry) => normalizeCorsOriginEntry(entry))
    .filter((entry): entry is string => Boolean(entry));

  return Array.from(new Set(normalizedOrigins));
}

function resolveCorsAllowedOrigins(options: {
  isProduction: boolean;
  rawValue: string | undefined;
  webBaseUrl: string;
}): string[] {
  const configuredOrigins = parseCorsAllowedOrigins(options.rawValue);
  if (configuredOrigins.length > 0) {
    const origins = options.isProduction
      ? [
          ...configuredOrigins,
          NOVELOS_STUDIO_WEB_BASE_URL,
          normalizeCorsOriginEntry(options.webBaseUrl),
          ...MCP_CLIENT_ORIGINS,
        ]
      : configuredOrigins;
    return Array.from(
      new Set(origins.filter((origin): origin is string => Boolean(origin))),
    );
  }
  if (!options.isProduction) return [];
  const webOrigin = normalizeCorsOriginEntry(options.webBaseUrl);
  return Array.from(
    new Set(
      webOrigin
        ? [...DEFAULT_PRODUCTION_CORS_ORIGINS, webOrigin]
        : DEFAULT_PRODUCTION_CORS_ORIGINS,
    ),
  );
}

@Injectable()
export class AppConfigService {
  private readonly selectedSupabase = resolveSupabaseTargetConfig(process.env);
  readonly databaseTarget = this.selectedSupabase.target;
  readonly nodeEnv = sanitizeText(process.env.NODE_ENV) ?? 'development';
  readonly isProduction = this.nodeEnv === 'production';
  readonly port = parseInteger(process.env.PORT, DEFAULT_DEV_PORT);
  readonly trustProxyHops = parseNonNegativeInteger(
    process.env.TRUST_PROXY_HOPS,
    this.isProduction ? 1 : 0,
  );
  readonly apiPrefix = 'api';
  readonly apiVersion = '1';

  readonly supabaseUrl = this.selectedSupabase.url;
  readonly supabaseAnonKey = this.selectedSupabase.anonKey;
  readonly supabaseServiceRoleKey = this.selectedSupabase.serviceRoleKey;
  /** Business PostgreSQL connection. Kept separate from the Supabase Auth project selector. */
  readonly selfhostedDatabaseUrl = sanitizeText(
    process.env.SELFHOSTED_DATABASE_URL,
  );
  readonly selfhostedPoolMax = Math.min(
    parseInteger(process.env.SELFHOSTED_PG_POOL_MAX, 8),
    20,
  );
  readonly selfhostedPoolIdleTimeoutMs = parseInteger(
    process.env.SELFHOSTED_PG_POOL_IDLE_TIMEOUT_MS,
    30_000,
  );
  readonly selfhostedPoolConnectionTimeoutMs = parseInteger(
    process.env.SELFHOSTED_PG_POOL_CONNECTION_TIMEOUT_MS,
    5_000,
  );
  readonly selfhostedPoolStatementTimeoutMs = parseInteger(
    process.env.SELFHOSTED_PG_STATEMENT_TIMEOUT_MS,
    30_000,
  );
  readonly paymentWebhookSecret = sanitizeText(
    process.env.PAYMENT_WEBHOOK_SECRET,
  );
  readonly manualPaymentBankBin = sanitizeText(process.env.PAYMENT_BANK_BIN);
  readonly manualPaymentAccountNumber = sanitizeText(
    process.env.PAYMENT_BANK_ACCOUNT_NUMBER,
  );
  readonly manualPaymentAccountName = sanitizeText(
    process.env.PAYMENT_BANK_ACCOUNT_NAME,
  );
  readonly manualPaymentQrTemplate =
    sanitizeText(process.env.PAYMENT_QR_TEMPLATE) ?? 'compact2';
  readonly aiPlatformOpenAiApiKey = sanitizeText(
    process.env.AI_PLATFORM_OPENAI_API_KEY,
  );
  readonly aiPlatformAnthropicApiKey = sanitizeText(
    process.env.AI_PLATFORM_ANTHROPIC_API_KEY,
  );
  readonly aiCredentialsEncryptionKey = sanitizeText(
    process.env.AI_CREDENTIALS_ENCRYPTION_KEY,
  );
  readonly aiCompatibleAllowedHosts = parseHostAllowlist(
    process.env.AI_COMPATIBLE_ALLOWED_HOSTS,
  );
  readonly aiMaxOutputTokens = parseInteger(
    process.env.AI_MAX_OUTPUT_TOKENS,
    4096,
  );
  readonly aiDailyCreditLimit = parseInteger(
    process.env.AI_DAILY_CREDIT_LIMIT,
    1000,
  );
  readonly aiMaxConcurrentPerUser = parseInteger(
    process.env.AI_MAX_CONCURRENT_PER_USER,
    2,
  );

  private readonly explicitApiBaseUrl =
    sanitizeText(process.env.NEST_API_BASE_URL) ??
    sanitizeText(process.env.VITE_NOVELOS_API_BASE_URL) ??
    sanitizeText(process.env.LEGACY_API_BASE_URL);
  readonly apiBaseUrl =
    this.explicitApiBaseUrl ??
    (this.isProduction
      ? NOVELOS_PROD_API_BASE_URL
      : `http://localhost:${this.port}`);
  readonly nestApiBaseUrl = this.apiBaseUrl;
  readonly apiV1Url = `${this.apiBaseUrl.replace(/\/+$/u, '')}/${this.apiPrefix}/v${this.apiVersion}`;
  readonly mcpResourceUrl = `${this.apiV1Url}/mcp`;
  readonly mcpProtectedResourceMetadataUrl = `${this.apiBaseUrl.replace(/\/+$/u, '')}/.well-known/oauth-protected-resource`;
  readonly supabaseOAuthIssuerUrl = this.supabaseUrl
    ? `${this.supabaseUrl.replace(/\/+$/u, '')}/auth/v1`
    : null;
  readonly mcpOAuthAudience =
    sanitizeText(process.env.MCP_OAUTH_AUDIENCE) ?? 'authenticated';
  readonly mcpOAuthAllowedRedirectHosts = parseHostAllowlist(
    process.env.MCP_OAUTH_ALLOWED_REDIRECT_HOSTS ??
      'chatgpt.com,openai.com,grok.com,console.x.ai,claude.ai,claude.com',
  );
  readonly openAiAppsDomainVerificationToken = sanitizeText(
    process.env.OPENAI_APPS_DOMAIN_VERIFICATION_TOKEN,
  );
  readonly githubOAuthClientId = sanitizeText(
    process.env.GITHUB_OAUTH_CLIENT_ID,
  );
  readonly githubOAuthClientSecret = sanitizeText(
    process.env.GITHUB_OAUTH_CLIENT_SECRET,
  );
  readonly githubCredentialsEncryptionKey = sanitizeText(
    process.env.GITHUB_CREDENTIALS_ENCRYPTION_KEY,
  );
  readonly githubOAuthScopes =
    sanitizeText(process.env.GITHUB_OAUTH_SCOPES) ?? '';
  readonly githubApiBaseUrl =
    sanitizeText(process.env.GITHUB_API_BASE_URL) ?? 'https://api.github.com';
  readonly githubApiVersion =
    sanitizeText(process.env.GITHUB_API_VERSION) ?? '2026-03-10';
  readonly webBaseUrl = resolveWebBaseUrl(this.isProduction);
  readonly githubOAuthCallbackUrl =
    sanitizeText(process.env.GITHUB_OAUTH_CALLBACK_URL) ??
    `${this.apiV1Url}/github-sync/oauth/callback`;
  readonly notionOAuthClientId = sanitizeText(
    process.env.NOTION_OAUTH_CLIENT_ID,
  );
  readonly notionOAuthClientSecret = sanitizeText(
    process.env.NOTION_OAUTH_CLIENT_SECRET,
  );
  readonly notionCredentialsEncryptionKey = sanitizeText(
    process.env.NOTION_CREDENTIALS_ENCRYPTION_KEY,
  );
  readonly notionOAuthCallbackUrl =
    sanitizeText(process.env.NOTION_OAUTH_CALLBACK_URL) ??
    `${this.apiV1Url}/notion-sync/oauth/callback`;
  readonly notionApiVersion =
    sanitizeText(process.env.NOTION_API_VERSION) ?? '2026-03-11';

  readonly corsAllowedOrigins = resolveCorsAllowedOrigins({
    isProduction: this.isProduction,
    rawValue: process.env.CORS_ALLOWED_ORIGINS,
    webBaseUrl: this.webBaseUrl,
  });
  readonly swaggerEnabled = parseBoolean(
    process.env.SWAGGER_ENABLED,
    !this.isProduction,
  );
  readonly swaggerPath = normalizePathSegment(
    process.env.SWAGGER_PATH,
    `${this.apiPrefix}/docs`,
  );
  readonly swaggerJsonPath = normalizePathSegment(
    process.env.SWAGGER_JSON_PATH,
    `${this.apiPrefix}/docs-json`,
  );
  readonly gptRateLimitPerMinute = parseInteger(
    process.env.GPT_RATE_LIMIT_PER_MINUTE,
    60,
  );
  readonly apiRateLimitPerMinute = parseInteger(
    process.env.API_RATE_LIMIT_PER_MINUTE,
    120,
  );
  readonly analyticsEnabled = parseBoolean(
    process.env.ANALYTICS_ENABLED,
    false,
  );
  readonly storyMaxPayloadBytes = parseInteger(
    process.env.STORY_MAX_PAYLOAD_BYTES,
    1_000_000,
  );
  readonly httpJsonBodyLimitBytes = parseInteger(
    process.env.HTTP_JSON_BODY_LIMIT_BYTES,
    512_000,
  );
  readonly mcpJsonBodyLimitBytes = parseInteger(
    process.env.MCP_JSON_BODY_LIMIT_BYTES,
    2_500_000,
  );

  assertRequiredSupabaseEnv(): void {
    if (!this.supabaseUrl) {
      throw new Error(
        'Missing SUPABASE_URL for the configured Supabase project',
      );
    }
    if (!this.supabaseAnonKey) {
      throw new Error(
        'Missing SUPABASE_ANON_KEY for the configured Supabase project',
      );
    }
    if (!this.supabaseServiceRoleKey) {
      throw new Error('Missing SUPABASE_SERVICE_ROLE_KEY');
    }
  }

  assertRequiredSelfHostedDatabaseEnv(): void {
    if (!this.selfhostedDatabaseUrl) {
      throw new Error(
        'Missing SELFHOSTED_DATABASE_URL for business PostgreSQL',
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(this.selfhostedDatabaseUrl);
    } catch {
      throw new Error('SELFHOSTED_DATABASE_URL must be a valid PostgreSQL URL');
    }

    if (
      !['postgres:', 'postgresql:'].includes(parsed.protocol) ||
      !parsed.hostname ||
      parsed.pathname.length < 2 ||
      parsed.pathname === '/'
    ) {
      throw new Error(
        'SELFHOSTED_DATABASE_URL must include a PostgreSQL scheme, host, and database name',
      );
    }
    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === 'supabase.co' ||
      hostname.endsWith('.supabase.co') ||
      hostname === 'supabase.com' ||
      hostname.endsWith('.supabase.com')
    ) {
      throw new Error(
        'SELFHOSTED_DATABASE_URL must point to SelfHosted PostgreSQL, not Supabase',
      );
    }
  }

  assertRequiredApiBaseEnv(): void {
    if (!this.apiBaseUrl) {
      throw new Error('Missing VITE_NOVELOS_API_BASE_URL');
    }
  }

  assertRequiredRuntimeEnv(): void {
    this.assertRequiredApiBaseEnv();
    this.assertRequiredSelfHostedDatabaseEnv();
    this.assertRequiredSupabaseEnv();
    if (this.isProduction && this.corsAllowedOrigins.includes('*')) {
      throw new Error('CORS_ALLOWED_ORIGINS cannot include "*" in production');
    }
  }
}
