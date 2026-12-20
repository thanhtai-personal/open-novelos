import { createClient, type Session } from "@supabase/supabase-js";
import type {
  AuthUser,
  BrowserAuthSession,
} from "@/modules/auth/domain/auth.types";
import { resolveNovelOsApiV1Url } from "@/shared/config/novelos-api-url";
import { selectedWebSupabaseProject } from "@/shared/config/selected-supabase-project.server";
import {
  classifyRefreshFailure,
  shouldRefreshAccessToken,
} from "@/modules/auth/domain/auth-session-policy.mjs";
import {
  appendAuthCookies,
  authCookieNames,
  clearAuthCookies,
  createCsrfToken,
  readCookie,
  refreshTokenFingerprint,
  type ServerAuthTokens,
} from "@/modules/auth/server/auth-cookie.server";

const REFRESH_EARLY_SECONDS = 60;
const refreshFlights = new Map<string, Promise<ServerAuthTokens>>();

type AuthErrorDetails = Record<string, unknown>;

export type ResolvedServerSession = {
  browserSession: BrowserAuthSession;
  accessToken: string;
  refreshed: boolean;
};

class AuthSessionError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details?: AuthErrorDetails,
  ) {
    super(code);
  }
}

function publicServerConfig(serverName: string, viteValue: string | undefined): string {
  const serverValue = process.env[serverName]?.trim();
  if (serverValue) return serverValue;
  const publicValue = viteValue?.trim();
  if (publicValue) return publicValue;
  throw new Error(`Missing public auth configuration: ${serverName}`);
}

export function canonicalWebOrigin(_request: Request): string {
  return new URL(
    publicServerConfig(
      "VITE_AUTH_REDIRECT_ORIGIN",
      import.meta.env.VITE_AUTH_REDIRECT_ORIGIN,
    ),
  ).origin;
}

export function novelOsServerApiV1Url(): string {
  const apiV1Url = resolveNovelOsApiV1Url(
    publicServerConfig(
      "VITE_NOVELOS_API_BASE_URL",
      import.meta.env.VITE_NOVELOS_API_BASE_URL,
    ),
  );
  if (import.meta.env.PROD) {
    const hostname = new URL(apiV1Url).hostname.toLowerCase();
    if (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1"
    ) {
      throw new Error(
        "VITE_NOVELOS_API_BASE_URL must point to the deployed NovelOS API in production",
      );
    }
  }
  return apiV1Url;
}

function supabaseServerClient() {
  const selected = selectedWebSupabaseProject();
  return createClient(
    selected.url,
    selected.key,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        flowType: "pkce",
      },
    },
  );
}

function sessionTokens(session: Session): ServerAuthTokens {
  if (!session.access_token || !session.refresh_token || !session.expires_at) {
    throw new AuthSessionError(401, "AUTH_SESSION_EXPIRED");
  }
  return {
    accessToken: session.access_token,
    refreshToken: session.refresh_token,
    expiresAt: session.expires_at,
  };
}

async function refreshTokens(refreshToken: string): Promise<ServerAuthTokens> {
  const fingerprint = refreshTokenFingerprint(refreshToken);
  const existing = refreshFlights.get(fingerprint);
  if (existing) return existing;

  const flight = (async () => {
    const { data, error } = await supabaseServerClient().auth.refreshSession({
      refresh_token: refreshToken,
    });
    if (error || !data.session) {
      const failure = classifyRefreshFailure(error?.status ?? 0);
      throw new AuthSessionError(failure.status, failure.code, {
        supabase: {
          code: error?.code ?? null,
          message: error?.message ?? "Refresh session failed",
          status: error?.status ?? null,
        },
      });
    }
    return sessionTokens(data.session);
  })();

  refreshFlights.set(fingerprint, flight);
  try {
    return await flight;
  } finally {
    refreshFlights.delete(fingerprint);
  }
}

async function fetchCurrentUser(accessToken: string): Promise<Response> {
  const url = `${novelOsServerApiV1Url()}/auth/me`;
  try {
    return await fetch(url, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "x-registration-site": "novelos",
      },
    });
  } catch (error) {
    console.error("[auth] NovelOS API request failed", {
      endpoint: url,
      error: error instanceof Error ? error.message : "UNKNOWN_FETCH_ERROR",
    });
    throw new AuthSessionError(502, "AUTH_UPSTREAM_NETWORK_ERROR", {
      upstreamStatus: null,
      upstream: { endpoint: url },
    });
  }
}

async function parseCurrentUser(response: Response): Promise<AuthUser> {
  if (response.ok) {
    return (await response.json()) as AuthUser;
  }

  const upstream = await readSafeUpstreamError(response);

  if (response.status === 401) {
    throw new AuthSessionError(401, "AUTH_SESSION_EXPIRED", {
      upstreamStatus: response.status,
      upstream,
    });
  }

  if (response.status === 403) {
    throw new AuthSessionError(403, "AUTH_SESSION_DENIED", {
      upstreamStatus: response.status,
      upstream,
    });
  }

  console.error("[auth] NovelOS API rejected auth profile request", {
    endpoint: response.url || `${novelOsServerApiV1Url()}/auth/me`,
    status: response.status,
    statusText: response.statusText,
    requestId: typeof upstream.requestId === "string" ? upstream.requestId : null,
  });

  throw new AuthSessionError(response.status, "AUTH_UPSTREAM_HTTP_ERROR", {
    upstreamStatus: response.status,
    upstream,
  });
}

async function readSafeUpstreamError(
  response: Response,
): Promise<Record<string, unknown>> {
  const safe: Record<string, unknown> = {
    status: response.status,
    statusText: response.statusText,
  };

  let payload: unknown;
  try {
    payload = await response.clone().json();
  } catch {
    return safe;
  }

  if (!payload || typeof payload !== "object") return safe;
  const source = payload as Record<string, unknown>;
  const allowedKeys = [
    "statusCode",
    "code",
    "error",
    "message",
    "path",
    "requestId",
    "timestamp",
  ] as const;

  for (const key of allowedKeys) {
    const value = source[key];
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      (Array.isArray(value) && value.every((item) => typeof item === "string"))
    ) {
      safe[key] = value;
    }
  }

  return safe;
}

function toBrowserSession(
  user: AuthUser,
  expiresAt: number,
  csrfToken: string,
): BrowserAuthSession {
  return {
    authenticated: true,
    user,
    userId: user.id,
    email: user.email,
    expiresAt,
    csrfToken,
  };
}

export async function resolveServerSession(
  request: Request,
  responseHeaders: Headers,
): Promise<ResolvedServerSession> {
  const names = authCookieNames();
  let accessToken = readCookie(request, names.access);
  let refreshToken = readCookie(request, names.refresh);
  const csrfToken = readCookie(request, names.csrf);
  if (!refreshToken || !csrfToken) {
    throw new AuthSessionError(401, "AUTH_SESSION_MISSING");
  }

  let expiresAt = accessToken ? readJwtExpiry(accessToken) : null;
  let refreshed = false;
  if (shouldRefreshAccessToken(expiresAt, Math.floor(Date.now() / 1000), REFRESH_EARLY_SECONDS)) {
    const tokens = await refreshTokens(refreshToken);
    accessToken = tokens.accessToken;
    refreshToken = tokens.refreshToken;
    expiresAt = tokens.expiresAt;
    appendAuthCookies(responseHeaders, tokens, csrfToken);
    refreshed = true;
  }
  if (!accessToken || !expiresAt) {
    throw new AuthSessionError(401, "AUTH_SESSION_EXPIRED");
  }

  let currentUserResponse = await fetchCurrentUser(accessToken);
  if (currentUserResponse.status === 401 && !refreshed) {
    const tokens = await refreshTokens(refreshToken);
    accessToken = tokens.accessToken;
    expiresAt = tokens.expiresAt;
    appendAuthCookies(responseHeaders, tokens, csrfToken);
    refreshed = true;
    currentUserResponse = await fetchCurrentUser(accessToken);
  }
  if (currentUserResponse.status === 401) {
    clearAuthCookies(responseHeaders);
  }

  const user = await parseCurrentUser(currentUserResponse);
  return {
    accessToken,
    refreshed,
    browserSession: toBrowserSession(user, expiresAt, csrfToken),
  };
}

export async function forceRefreshServerSession(
  request: Request,
  responseHeaders: Headers,
): Promise<string> {
  const names = authCookieNames();
  const refreshToken = readCookie(request, names.refresh);
  const csrfToken = readCookie(request, names.csrf);
  if (!refreshToken || !csrfToken) {
    throw new AuthSessionError(401, "AUTH_SESSION_MISSING");
  }
  const tokens = await refreshTokens(refreshToken);
  appendAuthCookies(responseHeaders, tokens, csrfToken);
  return tokens.accessToken;
}

export async function createServerSession(
  headers: Headers,
  input: {
    accessToken: string;
    refreshToken: string;
    expiresAt?: number | null;
  },
): Promise<BrowserAuthSession> {
  let tokens: ServerAuthTokens = {
    accessToken: input.accessToken,
    refreshToken: input.refreshToken,
    expiresAt: input.expiresAt ?? readJwtExpiry(input.accessToken) ?? 0,
  };

  if (
    !tokens.expiresAt ||
    tokens.expiresAt <= Math.floor(Date.now() / 1000) + REFRESH_EARLY_SECONDS
  ) {
    tokens = await refreshTokens(input.refreshToken);
  }

  let currentUserResponse = await fetchCurrentUser(tokens.accessToken);
  if (currentUserResponse.status === 401) {
    tokens = await refreshTokens(tokens.refreshToken);
    currentUserResponse = await fetchCurrentUser(tokens.accessToken);
  }

  const user = await parseCurrentUser(currentUserResponse);
  const csrfToken = createCsrfToken();
  appendAuthCookies(headers, tokens, csrfToken);
  return toBrowserSession(user, tokens.expiresAt, csrfToken);
}

export function clearServerSession(headers: Headers): void {
  clearAuthCookies(headers);
}

export function authSessionErrorResponse(
  error: unknown,
  headers: Headers,
): Response {
  if (error instanceof AuthSessionError) {
    if (error.code === "AUTH_SESSION_EXPIRED") {
      clearAuthCookies(headers);
    }
    return Response.json(
      {
        code: error.code,
        ...(error.details ?? {}),
      },
      { status: error.status, headers },
    );
  }

  console.error("[auth] Unexpected session error", {
    error: error instanceof Error ? error.message : "UNKNOWN_AUTH_ERROR",
  });
  return Response.json(
    {
      code: "AUTH_INTERNAL_ERROR",
      error: error instanceof Error ? error.message : "Unknown auth error",
    },
    { status: 500, headers },
  );
}

function readJwtExpiry(token: string): number | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    ) as { exp?: unknown };
    return typeof decoded.exp === "number" ? decoded.exp : null;
  } catch {
    return null;
  }
}
