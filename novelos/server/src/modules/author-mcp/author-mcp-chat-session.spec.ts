import {
  authenticatedOAuthTokenSessionId,
  resolveAuthorMcpChatSession,
} from '@server/root/modules/author-mcp/author-mcp-chat-session';

describe('trusted NovelOS MCP chat session resolution', () => {
  it('uses host conversation metadata when available', () => {
    expect(
      resolveAuthorMcpChatSession({
        oauthClientId: 'oauth-client',
        hostSessionId: ' conversation-id ',
        authenticatedTokenSessionId:
          authenticatedOAuthTokenSessionId('oauth-token'),
      }),
    ).toEqual({
      oauthClientId: 'oauth-client',
      chatSessionId: 'conversation-id',
    });
  });

  it('falls back to one already-validated OAuth token, never to client ID alone', () => {
    const tokenSession = authenticatedOAuthTokenSessionId(
      'private-oauth-token',
    );
    expect(tokenSession).toMatch(/^oauth-token:[0-9a-f]{64}$/u);
    expect(tokenSession).not.toContain('private-oauth-token');
    expect(authenticatedOAuthTokenSessionId('different-oauth-token')).not.toBe(
      tokenSession,
    );
    expect(
      resolveAuthorMcpChatSession({
        oauthClientId: 'oauth-client',
        hostSessionId: undefined,
        authenticatedTokenSessionId: tokenSession,
      }),
    ).toEqual({
      oauthClientId: 'oauth-client',
      chatSessionId: tokenSession,
    });
  });

  it('never grants a session from an OAuth client name alone', () => {
    expect(
      resolveAuthorMcpChatSession({
        oauthClientId: 'oauth-client',
        hostSessionId: undefined,
        authenticatedTokenSessionId: null,
      }),
    ).toBeUndefined();
    expect(
      resolveAuthorMcpChatSession({
        oauthClientId: null,
        hostSessionId: 'conversation-id',
        authenticatedTokenSessionId: authenticatedOAuthTokenSessionId('token'),
      }),
    ).toBeUndefined();
  });
});
