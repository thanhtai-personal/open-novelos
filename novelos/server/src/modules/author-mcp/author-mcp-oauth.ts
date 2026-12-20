import type { AppConfigService } from '@server/root/common/config/app-config.service';

export const AUTHOR_MCP_OAUTH_SCOPES = ['openid', 'email', 'profile'] as const;

type AuthorMcpOAuthConfig = Pick<
  AppConfigService,
  | 'mcpProtectedResourceMetadataUrl'
  | 'mcpResourceUrl'
  | 'supabaseOAuthIssuerUrl'
  | 'webBaseUrl'
>;

/** Minimal shape of an incoming HTTP request, enough to resolve its origin. */
export type AuthorMcpRequestLike = {
  headers?: Record<string, string | string[] | undefined>;
  hostname?: string;
};

function firstHeaderValue(
  value: string | string[] | undefined,
): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

function isSafeRequestHost(host: string): boolean {
  // Hostname with an optional port, or a bracketed IPv6 literal with an
  // optional port. Rejects anything that could smuggle a path, userinfo,
  // or whitespace into a URL built from the Host header.
  return (
    /^[A-Za-z0-9._~-]+(?::\d{1,5})?$/.test(host) ||
    /^\[[0-9A-Fa-f:]+\](?::\d{1,5})?$/.test(host)
  );
}

function isLoopbackHost(host: string): boolean {
  const colonIndex = host.indexOf(':');
  const withoutPort = host.startsWith('[')
    ? host.slice(0, host.indexOf(']') + 1)
    : colonIndex === -1
      ? host
      : host.slice(0, colonIndex);
  const lower = withoutPort.toLowerCase();
  return (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '[::1]' ||
    lower.endsWith('.localhost')
  );
}

/**
 * Resolve the public base URL the client used for this request, so OAuth
 * discovery answers on the same host the client connected to. The API is
 * served under more than one domain while the configured resource URL only
 * names one of them; answering with the request host keeps every domain
 * working without giving up the configured URL.
 *
 * Returns undefined when no trustworthy public origin can be derived
 * (missing or unsafe Host header, loopback host); callers then fall back
 * to the configured URL, which keeps local development and unit tests on
 * the previous behaviour.
 */
export function resolveAuthorMcpRequestBaseUrl(
  request: AuthorMcpRequestLike | undefined | null,
): string | undefined {
  const headers = request?.headers ?? {};
  const rawHost =
    firstHeaderValue(headers.host) ??
    firstHeaderValue(headers['x-forwarded-host']) ??
    request?.hostname?.trim();
  if (!rawHost || !isSafeRequestHost(rawHost)) return undefined;
  if (isLoopbackHost(rawHost)) return undefined;
  const forwardedProto = firstHeaderValue(headers['x-forwarded-proto'])
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  // Only an explicit http signal from the proxy yields http: behind a
  // TLS-terminating proxy the local connection is plain HTTP, so a bare
  // http here would mislabel a public HTTPS endpoint.
  const protocol = forwardedProto === 'http' ? 'http' : 'https';
  return `${protocol}://${rawHost}`;
}

function withRequestBaseUrl(
  configuredUrl: string,
  requestBaseUrl: string | undefined,
): string {
  const baseUrl = requestBaseUrl?.replace(/\/+$/u, '');
  if (!baseUrl) return configuredUrl;
  try {
    return `${baseUrl}${new URL(configuredUrl).pathname}`;
  } catch {
    return configuredUrl;
  }
}

export function authorMcpSecuritySchemes() {
  return [{ type: 'oauth2' as const, scopes: [...AUTHOR_MCP_OAUTH_SCOPES] }];
}

export function buildAuthorMcpProtectedResourceMetadata(
  config: AuthorMcpOAuthConfig,
  requestBaseUrl?: string,
) {
  const webBaseUrl = config.webBaseUrl.replace(/\/+$/u, '');
  return {
    resource: withRequestBaseUrl(config.mcpResourceUrl, requestBaseUrl),
    authorization_servers: config.supabaseOAuthIssuerUrl
      ? [config.supabaseOAuthIssuerUrl]
      : [],
    scopes_supported: [...AUTHOR_MCP_OAUTH_SCOPES],
    bearer_methods_supported: ['header'],
    resource_name: 'NovelOS',
    resource_documentation: `${webBaseUrl}/document`,
    resource_policy_uri: `${webBaseUrl}/privacy`,
    resource_tos_uri: `${webBaseUrl}/terms`,
  };
}

export function buildAuthorMcpAuthChallenge(
  config: Pick<AppConfigService, 'mcpProtectedResourceMetadataUrl'>,
  requestBaseUrl?: string,
): string {
  const metadataUrl = withRequestBaseUrl(
    config.mcpProtectedResourceMetadataUrl,
    requestBaseUrl,
  );
  return `Bearer resource_metadata="${metadataUrl}", error="invalid_token", error_description="NovelOS authentication required"`;
}

export function authorMcpAuthenticationRequiredResult(
  config: Pick<AppConfigService, 'mcpProtectedResourceMetadataUrl'>,
) {
  return {
    content: [
      {
        type: 'text' as const,
        text: 'Authentication required: connect your NovelOS account to continue.',
      },
    ],
    _meta: {
      'mcp/www_authenticate': [buildAuthorMcpAuthChallenge(config)],
    },
    isError: true,
  };
}
