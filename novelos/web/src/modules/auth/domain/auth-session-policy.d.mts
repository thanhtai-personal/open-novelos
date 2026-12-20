export const AUTH_SESSION_CHANGED_EVENT: "novelos:auth-session-changed";
export function refreshFailureEndsSession(status: number): boolean;
export function classifyRefreshFailure(status: number): {
  status: 401 | 503;
  code: "AUTH_SESSION_EXPIRED" | "AUTH_REFRESH_TEMPORARY_FAILURE";
};
export function shouldRefreshAccessToken(
  expiresAt: number | null,
  nowSeconds: number,
  earlySeconds?: number,
): boolean;
export function createSignInHref(returnTo: string): string;
export function getOAuthReturnTo(search: string): string | null;
export function startOAuthAfterLocalSessionReset<TResult>(
  initializeAuth: () => Promise<unknown>,
  resetLocalSession: () => Promise<unknown>,
  startOAuth: () => Promise<TResult>,
): Promise<TResult>;
