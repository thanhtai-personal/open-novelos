import { createHash } from 'node:crypto';

export type AuthorMcpChatSession = {
  oauthClientId: string;
  chatSessionId: string;
};

/**
 * Server-only fallback for MCP hosts that omit openai/session.
 * Called only after the OAuth bearer token was validated by AuthorMcpService.
 * Never expose the original access token or its fingerprint to the model.
 *
 * This scopes fallback grants to one access token, NOT to all conversations
 * using an OAuth client. Refreshing the token requires a fresh grant.
 */
export function authenticatedOAuthTokenSessionId(accessToken: string): string {
  return `oauth-token:${createHash('sha256').update(accessToken).digest('hex')}`;
}

export function resolveAuthorMcpChatSession(params: {
  oauthClientId: string | null;
  hostSessionId: unknown;
  authenticatedTokenSessionId: string | null;
}): AuthorMcpChatSession | undefined {
  if (!params.oauthClientId) return undefined;

  const hostSessionId =
    typeof params.hostSessionId === 'string' ? params.hostSessionId.trim() : '';
  const chatSessionId = hostSessionId || params.authenticatedTokenSessionId;
  if (!chatSessionId) return undefined;

  return { oauthClientId: params.oauthClientId, chatSessionId };
}
