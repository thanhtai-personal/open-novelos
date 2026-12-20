import { AppConfigService } from '@server/root/common/config/app-config.service';

describe('AppConfigService security limits', () => {
  const originalApiLimit = process.env.API_RATE_LIMIT_PER_MINUTE;
  const originalSelfHostedDatabaseUrl = process.env.SELFHOSTED_DATABASE_URL;
  const originalSelfHostedAuthDataEnabled = process.env.SELFHOSTED_AUTH_DATA_ENABLED;
  const originalSelfHostedProjectsEnabled = process.env.SELFHOSTED_PROJECTS_ENABLED;
  const originalSelfHostedProjectsCutoverReady = process.env.SELFHOSTED_PROJECTS_CUTOVER_READY;
  const originalSelfHostedAuthDataCutoverReady =
    process.env.SELFHOSTED_AUTH_DATA_CUTOVER_READY;
  const originalPoolMax = process.env.SELFHOSTED_PG_POOL_MAX;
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
    if (originalPoolMax === undefined) delete process.env.SELFHOSTED_PG_POOL_MAX;
    else process.env.SELFHOSTED_PG_POOL_MAX = originalPoolMax;
    if (originalSelfHostedDatabaseUrl === undefined) {
      delete process.env.SELFHOSTED_DATABASE_URL;
    } else {
      process.env.SELFHOSTED_DATABASE_URL = originalSelfHostedDatabaseUrl;
    }
    if (originalSelfHostedAuthDataEnabled === undefined) {
      delete process.env.SELFHOSTED_AUTH_DATA_ENABLED;
    } else {
      process.env.SELFHOSTED_AUTH_DATA_ENABLED = originalSelfHostedAuthDataEnabled;
    }
    if (originalSelfHostedProjectsEnabled === undefined) {
      delete process.env.SELFHOSTED_PROJECTS_ENABLED;
    } else {
      process.env.SELFHOSTED_PROJECTS_ENABLED = originalSelfHostedProjectsEnabled;
    }
    if (originalSelfHostedProjectsCutoverReady === undefined) {
      delete process.env.SELFHOSTED_PROJECTS_CUTOVER_READY;
    } else {
      process.env.SELFHOSTED_PROJECTS_CUTOVER_READY = originalSelfHostedProjectsCutoverReady;
    }
    if (originalSelfHostedAuthDataCutoverReady === undefined) {
      delete process.env.SELFHOSTED_AUTH_DATA_CUTOVER_READY;
    } else {
      process.env.SELFHOSTED_AUTH_DATA_CUTOVER_READY =
        originalSelfHostedAuthDataCutoverReady;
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

  it('requires SelfHosted PostgreSQL when Auth business-data routing is enabled', () => {
    delete process.env.SELFHOSTED_DATABASE_URL;
    process.env.SELFHOSTED_AUTH_DATA_ENABLED = 'true';
    const config = new AppConfigService();
    expect(() => config.assertRequiredRuntimeEnv()).toThrow(
      'Missing SELFHOSTED_DATABASE_URL',
    );
  });

  it.each([
    'postgres://user:pass@postgres:5432/novelos',
    'postgresql://user:pass@127.0.0.1:5432/novelos',
  ])('accepts a valid PostgreSQL URL: %s', (url) => {
    process.env.SELFHOSTED_DATABASE_URL = url;
    expect(() => new AppConfigService().assertRequiredSelfHostedDatabaseEnv())
      .not.toThrow();
  });

  it.each([
    'https://db.example.com/novelos',
    'postgres://postgres:5432',
    'postgres://user:author@example.com:5432/postgres',
    'postgres://',
    'not-a-url',
  ])('rejects an invalid PostgreSQL URL: %s', (url) => {
    process.env.SELFHOSTED_DATABASE_URL = url;
    expect(() => new AppConfigService().assertRequiredSelfHostedDatabaseEnv())
      .toThrow('SELFHOSTED_DATABASE_URL');
  });

  it('blocks Auth routing until the complete consumer cutover is explicitly verified', () => {
    process.env.SELFHOSTED_DATABASE_URL =
      'postgresql://user:pass@127.0.0.1:5432/novelos';
    process.env.SELFHOSTED_AUTH_DATA_ENABLED = 'true';
    delete process.env.SELFHOSTED_AUTH_DATA_CUTOVER_READY;
    expect(() => new AppConfigService().assertRequiredRuntimeEnv()).toThrow(
      'SELFHOSTED_AUTH_DATA_CUTOVER_READY=true',
    );

    process.env.SELFHOSTED_AUTH_DATA_CUTOVER_READY = 'true';
    expect(() => new AppConfigService().assertRequiredRuntimeEnv()).not.toThrow();
  });

  it('keeps Auth business-data routing disabled until an explicit cutover', () => {
    delete process.env.SELFHOSTED_AUTH_DATA_ENABLED;
    expect(new AppConfigService().selfhostedAuthDataEnabled).toBe(false);
    process.env.SELFHOSTED_AUTH_DATA_ENABLED = 'true';
    expect(new AppConfigService().selfhostedAuthDataEnabled).toBe(true);
  });


  it('keeps SelfHosted project routing disabled until an explicit project cutover', () => {
    delete process.env.SELFHOSTED_PROJECTS_ENABLED;
    delete process.env.SELFHOSTED_PROJECTS_CUTOVER_READY;
    expect(new AppConfigService().selfhostedProjectsEnabled).toBe(false);

    process.env.SELFHOSTED_PROJECTS_ENABLED = 'true';
    process.env.SELFHOSTED_DATABASE_URL = 'postgresql://user:pass@127.0.0.1:5432/novelos';
    expect(() => new AppConfigService().assertRequiredRuntimeEnv()).toThrow(
      'SELFHOSTED_PROJECTS_CUTOVER_READY=true',
    );

    process.env.SELFHOSTED_PROJECTS_CUTOVER_READY = 'true';
    expect(() => new AppConfigService().assertRequiredRuntimeEnv()).not.toThrow();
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
    expect(config.mcpResourceUrl).toBe(
      'https://example.com/api/v1/mcp',
    );
    expect(config.mcpProtectedResourceMetadataUrl).toBe(
      'https://example.com',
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
