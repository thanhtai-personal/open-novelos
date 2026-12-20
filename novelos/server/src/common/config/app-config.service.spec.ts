import { AppConfigService } from '@server/root/common/config/app-config.service';

describe('AppConfigService security limits', () => {
  const originalApiLimit = process.env.API_RATE_LIMIT_PER_MINUTE;
  const originalSelfHostedDatabaseUrl = process.env.SELFHOSTED_DATABASE_URL;
  const originalPoolMax = process.env.SELFHOSTED_PG_POOL_MAX;
  const originalSupabaseEnv = {
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
  const originalNodeEnv = process.env.NODE_ENV;
  const originalTrustProxyHops = process.env.TRUST_PROXY_HOPS;
  const originalCorsOrigins = process.env.CORS_ALLOWED_ORIGINS;
  const originalNovelOsWebBaseUrl = process.env.NOVELOS_WEB_BASE_URL;
  const originalAnalyticsEnabled = process.env.ANALYTICS_ENABLED;
  const originalNestApiBaseUrl = process.env.NEST_API_BASE_URL;
  const originalViteApiBaseUrl = process.env.VITE_NOVELOS_API_BASE_URL;
  const originalVerificationToken =
    process.env.OPENAI_APPS_DOMAIN_VERIFICATION_TOKEN;
  const originalMcpRedirectHosts = process.env.MCP_OAUTH_ALLOWED_REDIRECT_HOSTS;

  afterEach(() => {
    if (originalPoolMax === undefined)
      delete process.env.SELFHOSTED_PG_POOL_MAX;
    else process.env.SELFHOSTED_PG_POOL_MAX = originalPoolMax;
    if (originalSelfHostedDatabaseUrl === undefined) {
      delete process.env.SELFHOSTED_DATABASE_URL;
    } else {
      process.env.SELFHOSTED_DATABASE_URL = originalSelfHostedDatabaseUrl;
    }
    for (const [name, value] of Object.entries(originalSupabaseEnv)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    if (originalMcpRedirectHosts === undefined) {
      delete process.env.MCP_OAUTH_ALLOWED_REDIRECT_HOSTS;
    } else {
      process.env.MCP_OAUTH_ALLOWED_REDIRECT_HOSTS = originalMcpRedirectHosts;
    }
    if (originalApiLimit === undefined) {
      delete process.env.API_RATE_LIMIT_PER_MINUTE;
    } else {
      process.env.API_RATE_LIMIT_PER_MINUTE = originalApiLimit;
    }
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalTrustProxyHops === undefined) {
      delete process.env.TRUST_PROXY_HOPS;
    } else {
      process.env.TRUST_PROXY_HOPS = originalTrustProxyHops;
    }
    if (originalCorsOrigins === undefined) {
      delete process.env.CORS_ALLOWED_ORIGINS;
    } else {
      process.env.CORS_ALLOWED_ORIGINS = originalCorsOrigins;
    }
    if (originalNovelOsWebBaseUrl === undefined) {
      delete process.env.NOVELOS_WEB_BASE_URL;
    } else {
      process.env.NOVELOS_WEB_BASE_URL = originalNovelOsWebBaseUrl;
    }
    if (originalAnalyticsEnabled === undefined) {
      delete process.env.ANALYTICS_ENABLED;
    } else {
      process.env.ANALYTICS_ENABLED = originalAnalyticsEnabled;
    }
    if (originalNestApiBaseUrl === undefined)
      delete process.env.NEST_API_BASE_URL;
    else process.env.NEST_API_BASE_URL = originalNestApiBaseUrl;
    if (originalViteApiBaseUrl === undefined) {
      delete process.env.VITE_NOVELOS_API_BASE_URL;
    } else {
      process.env.VITE_NOVELOS_API_BASE_URL = originalViteApiBaseUrl;
    }
    if (originalVerificationToken === undefined) {
      delete process.env.OPENAI_APPS_DOMAIN_VERIFICATION_TOKEN;
    } else {
      process.env.OPENAI_APPS_DOMAIN_VERIFICATION_TOKEN =
        originalVerificationToken;
    }
  });

  it('requires a SelfHosted business database URL only when explicitly asserted', () => {
    delete process.env.SELFHOSTED_DATABASE_URL;
    const config = new AppConfigService();
    expect(config.selfhostedDatabaseUrl).toBeNull();
    expect(() => config.assertRequiredSelfHostedDatabaseEnv()).toThrow(
      'Missing SELFHOSTED_DATABASE_URL',
    );
  });

  it('always requires SelfHosted PostgreSQL at runtime', () => {
    delete process.env.SELFHOSTED_DATABASE_URL;
    const config = new AppConfigService();
    expect(() => config.assertRequiredRuntimeEnv()).toThrow(
      'Missing SELFHOSTED_DATABASE_URL',
    );
  });

  it.each([
    'postgres://user:pass@postgres:5432/novelos',
    'postgresql://user:pass@127.0.0.1:5432/novelos',
    'postgres://user:pass@db.example.com:5432/novelos',
  ])('accepts a valid PostgreSQL URL: %s', (url) => {
    process.env.SELFHOSTED_DATABASE_URL = url;
    expect(() =>
      new AppConfigService().assertRequiredSelfHostedDatabaseEnv(),
    ).not.toThrow();
  });

  it.each([
    'https://db.example.com/novelos',
    'postgres://postgres:5432',
    'postgres://user:pass@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres',
    'postgres://user:pass@db.abcdef.supabase.co:5432/postgres',
    'postgres://',
    'not-a-url',
  ])('rejects an invalid PostgreSQL URL: %s', (url) => {
    process.env.SELFHOSTED_DATABASE_URL = url;
    expect(() =>
      new AppConfigService().assertRequiredSelfHostedDatabaseEnv(),
    ).toThrow('SELFHOSTED_DATABASE_URL');
  });

  it('always requires Supabase Auth env at runtime', () => {
    process.env.SELFHOSTED_DATABASE_URL =
      'postgresql://user:pass@127.0.0.1:5432/novelos';
    for (const name of Object.keys(originalSupabaseEnv)) {
      delete process.env[name];
    }
    expect(() => new AppConfigService().assertRequiredRuntimeEnv()).toThrow(
      'Missing SUPABASE_URL',
    );
  });

  it('accepts runtime env when SelfHosted DB and Supabase are both configured', () => {
    process.env.SELFHOSTED_DATABASE_URL =
      'postgresql://user:pass@127.0.0.1:5432/novelos';
    process.env.SUPABASE_URL = 'https://primary.supabase.co';
    process.env.SUPABASE_ANON_KEY = 'primary-anon';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'primary-service';
    expect(() =>
      new AppConfigService().assertRequiredRuntimeEnv(),
    ).not.toThrow();
  });

  it('uses conservative defaults for the SelfHosted PostgreSQL pool', () => {
    const config = new AppConfigService();
    expect(config.selfhostedPoolMax).toBe(8);
    expect(config.selfhostedPoolIdleTimeoutMs).toBe(30_000);
    expect(config.selfhostedPoolConnectionTimeoutMs).toBe(5_000);
    expect(config.selfhostedPoolStatementTimeoutMs).toBe(30_000);
  });

  it('caps the configured SelfHosted pool size to protect the VPS', () => {
    process.env.SELFHOSTED_PG_POOL_MAX = '100';
    expect(new AppConfigService().selfhostedPoolMax).toBe(20);
  });

  it('supports an analytics kill switch without disabling core APIs', () => {
    process.env.ANALYTICS_ENABLED = 'false';
    expect(new AppConfigService().analyticsEnabled).toBe(false);
  });

  it('defaults the general API limit to 120 requests per minute', () => {
    delete process.env.API_RATE_LIMIT_PER_MINUTE;
    expect(new AppConfigService().apiRateLimitPerMinute).toBe(120);
  });

  it('accepts a positive configured general API limit', () => {
    process.env.API_RATE_LIMIT_PER_MINUTE = '75';
    expect(new AppConfigService().apiRateLimitPerMinute).toBe(75);
  });

  it('trusts one reverse-proxy hop in production by default', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.TRUST_PROXY_HOPS;
    expect(new AppConfigService().trustProxyHops).toBe(1);
  });

  it('does not trust forwarded addresses in development by default', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.TRUST_PROXY_HOPS;
    expect(new AppConfigService().trustProxyHops).toBe(0);
  });

  it('allows MCP client origins by default', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.CORS_ALLOWED_ORIGINS;

    expect(new AppConfigService().corsAllowedOrigins).toEqual(
      expect.arrayContaining([
        'https://chatgpt.com',
        'https://platform.openai.com',
      ]),
    );
  });

  it('keeps MCP client origins when other CORS origins are configured', () => {
    process.env.NODE_ENV = 'production';
    process.env.CORS_ALLOWED_ORIGINS = 'https://custom.example';

    expect(new AppConfigService().corsAllowedOrigins).toEqual(
      expect.arrayContaining([
        'https://custom.example',
        'https://chatgpt.com',
        'https://platform.openai.com',
      ]),
    );
  });

  it('allows the configured NovelOS web origin without duplicating CORS deployment config', () => {
    process.env.NODE_ENV = 'production';
    process.env.NOVELOS_WEB_BASE_URL = 'https://studio.example.com/dashboard';
    process.env.CORS_ALLOWED_ORIGINS = 'https://reader.example.com';

    expect(new AppConfigService().corsAllowedOrigins).toEqual(
      expect.arrayContaining([
        'https://reader.example.com',
        'https://studio.example.com',
      ]),
    );
  });

  it('uses the server API origin as the canonical MCP host', () => {
    process.env.NEST_API_BASE_URL = 'https://example.com';
    process.env.VITE_NOVELOS_API_BASE_URL = 'http://localhost:3056';

    const config = new AppConfigService();

    expect(config.apiBaseUrl).toBe('https://example.com');
    expect(config.mcpResourceUrl).toBe('https://example.com/api/v1/mcp');
    expect(config.mcpProtectedResourceMetadataUrl).toBe(
      'https://example.com/.well-known/oauth-protected-resource',
    );
  });

  it('allows Grok and Claude OAuth callback hosts alongside ChatGPT by default', () => {
    delete process.env.MCP_OAUTH_ALLOWED_REDIRECT_HOSTS;
    const config = new AppConfigService();
    expect(config.mcpOAuthAllowedRedirectHosts).toEqual([
      'chatgpt.com',
      'openai.com',
      'grok.com',
      'console.x.ai',
      'claude.ai',
      'claude.com',
    ]);
  });

  it('preserves a configured OAuth redirect allowlist', () => {
    process.env.MCP_OAUTH_ALLOWED_REDIRECT_HOSTS = 'chatgpt.com,grok.com';
    expect(new AppConfigService().mcpOAuthAllowedRedirectHosts).toEqual([
      'chatgpt.com',
      'grok.com',
    ]);
  });

  it('keeps an OpenAI domain verification token server-only', () => {
    process.env.OPENAI_APPS_DOMAIN_VERIFICATION_TOKEN = ' verification-token ';
    expect(new AppConfigService().openAiAppsDomainVerificationToken).toBe(
      'verification-token',
    );
  });
});
