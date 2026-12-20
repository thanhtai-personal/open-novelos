import {
  buildAuthorMcpAuthChallenge,
  buildAuthorMcpProtectedResourceMetadata,
} from '@server/root/modules/author-mcp/author-mcp-oauth';

describe('author MCP OAuth discovery', () => {
  const config = {
    mcpProtectedResourceMetadataUrl:
      'https://api.example.com/.well-known/oauth-protected-resource',
    mcpResourceUrl: 'https://api.example.com/api/v1/mcp',
    supabaseOAuthIssuerUrl: 'https://project.supabase.co/auth/v1',
    webBaseUrl: 'https://app.example.com',
  } as never;

  it('publishes one canonical protected resource and public policy links', () => {
    expect(buildAuthorMcpProtectedResourceMetadata(config)).toEqual({
      resource: 'https://api.example.com/api/v1/mcp',
      authorization_servers: ['https://project.supabase.co/auth/v1'],
      scopes_supported: ['openid', 'email', 'profile'],
      bearer_methods_supported: ['header'],
      resource_name: 'NovelOS',
      resource_documentation: 'https://app.example.com/support',
      resource_policy_uri: 'https://app.example.com/privacy',
      resource_tos_uri: 'https://app.example.com/terms',
    });
  });

  it('uses the same canonical metadata URL in every auth challenge', () => {
    expect(buildAuthorMcpAuthChallenge(config)).toBe(
      'Bearer resource_metadata="https://api.example.com/.well-known/oauth-protected-resource", error="invalid_token", error_description="NovelOS authentication required"',
    );
  });
});
