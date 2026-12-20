import { UnauthorizedException } from '@nestjs/common';
import { assertAuthorMcpTokenClaims } from '@server/root/modules/author-mcp/author-mcp.service';

function token(claims: Record<string, unknown>): string {
  return `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`;
}

describe('author MCP OAuth token policy', () => {
  const expected = {
    audience: 'authenticated',
    issuer: 'https://project.supabase.co/auth/v1',
  };

  it('accepts OAuth access tokens from the configured issuer and audience', () => {
    expect(() =>
      assertAuthorMcpTokenClaims(
        token({
          aud: 'authenticated',
          client_id: 'oauth-client',
          iss: expected.issuer,
        }),
        expected,
      ),
    ).not.toThrow();
  });

  it('rejects a browser session without an OAuth client', () => {
    expect(() =>
      assertAuthorMcpTokenClaims(
        token({ aud: 'authenticated', iss: expected.issuer }),
        expected,
      ),
    ).toThrow(UnauthorizedException);
  });

  it('rejects the wrong resource audience', () => {
    expect(() =>
      assertAuthorMcpTokenClaims(
        token({
          aud: 'another-resource',
          client_id: 'oauth-client',
          iss: expected.issuer,
        }),
        expected,
      ),
    ).toThrow(UnauthorizedException);
  });

  it('rejects expired OAuth access tokens before an operation runs', () => {
    expect(() =>
      assertAuthorMcpTokenClaims(
        token({
          aud: 'authenticated',
          client_id: 'oauth-client',
          exp: 1,
          iss: expected.issuer,
        }),
        expected,
      ),
    ).toThrow(UnauthorizedException);
  });

  it('accepts current OAuth access tokens with Supabase standard claims', () => {
    expect(() =>
      assertAuthorMcpTokenClaims(
        token({
          aud: 'authenticated',
          client_id: 'oauth-client',
          exp: Math.floor(Date.now() / 1000) + 300,
          iss: expected.issuer,
        }),
        expected,
      ),
    ).not.toThrow();
  });
});
