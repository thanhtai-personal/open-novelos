export const AUTH_SESSION_CHANGED_EVENT = "novelos:auth-session-changed";

export function refreshFailureEndsSession(status) {
  return status === 400 || status === 401;
}

export function classifyRefreshFailure(status) {
  if (refreshFailureEndsSession(status)) {
    return {
      status: 401,
      code: "AUTH_SESSION_EXPIRED",
    };
  }
  return {
    status: 503,
    code: "AUTH_REFRESH_TEMPORARY_FAILURE",
  };
}

export function shouldRefreshAccessToken(expiresAt, nowSeconds, earlySeconds = 60) {
  return (
    typeof expiresAt !== "number" ||
    expiresAt - nowSeconds <= earlySeconds
  );
}

export function createSignInHref(returnTo) {
  const destination = safeInternalReturnTo(returnTo);
  return destination
    ? `/?returnTo=${encodeURIComponent(destination)}#auth`
    : "/#auth";
}

export function getOAuthReturnTo(search) {
  return safeInternalReturnTo(new URLSearchParams(search).get("returnTo"));
}

// Finish any in-flight restore, then remove the previous local Supabase session
// before signInWithOAuth writes a new PKCE verifier. Otherwise stale-session
// cleanup can run later and delete the verifier needed by the callback.
export async function startOAuthAfterLocalSessionReset(
  initializeAuth,
  resetLocalSession,
  startOAuth,
) {
  await initializeAuth();
  await resetLocalSession();
  return startOAuth();
}

function safeInternalReturnTo(value) {
  if (
    typeof value !== "string" ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    value.includes("\\")
  ) {
    return null;
  }
  return value;
}
