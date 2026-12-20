import type {
  AuthResult,
  AuthUser,
  BrowserAuthSession,
  UpdateProfileInput,
} from "@/modules/auth/domain/auth.types";
import {
  clearBrowserAuthSession,
  ensureBrowserAuthSession,
  getBrowserAuthSession,
  refreshBrowserAuthSession,
} from "@/modules/auth/infrastructure/browser-auth-session";
import { publishAuthEvent } from "@/modules/auth/infrastructure/auth-cross-tab";

class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code?: string,
    message?: string,
  ) {
    super(message || code || `Request failed (${status})`);
  }
}

export function loadAuthSession(): BrowserAuthSession | null {
  return getBrowserAuthSession();
}

export function clearAuthSession(): void {
  clearBrowserAuthSession();
}

export async function initializeAuth(): Promise<BrowserAuthSession | null> {
  const result = await ensureBrowserAuthSession();
  return result.status === "authenticated" ? result.session : null;
}

export async function getCurrentUser(): Promise<AuthUser> {
  const result = await ensureBrowserAuthSession();
  if (result.status !== "authenticated") {
    throw new ApiRequestError(401, "AUTH_SESSION_MISSING");
  }
  return result.session.user;
}

export async function authenticatedApiRequest<T>(
  pathname: string,
  init: RequestInit = {},
  _retry = true,
): Promise<T> {
  const session = await ensureBrowserAuthSession();
  if (session.status !== "authenticated") {
    throw new ApiRequestError(401, "AUTH_SESSION_MISSING");
  }
  return parseResponse<T>(await bffRequest(pathname, init, true));
}

export async function authenticatedApiBlob(pathname: string): Promise<Blob> {
  const session = await ensureBrowserAuthSession();
  if (session.status !== "authenticated") {
    throw new ApiRequestError(401, "AUTH_SESSION_MISSING");
  }
  const response = await bffRequest(pathname, { method: "GET" }, true);
  if (!response.ok) await parseResponse<never>(response);
  return response.blob();
}

export async function publicApiRequest<T>(
  pathname: string,
  init: RequestInit = {},
): Promise<T> {
  if (isStateChanging(init.method ?? "GET")) {
    await ensureBrowserAuthSession();
  }
  return parseResponse<T>(await bffRequest(pathname, init, false));
}

export async function startGoogleOAuth(
  returnTo = window.location.pathname + window.location.search,
): Promise<void> {
  window.location.assign(
    `/api/auth/oauth/google/start?returnTo=${encodeURIComponent(returnTo)}`,
  );
}

export async function signInWithPassword(identifier: string, password: string): Promise<void> {
  const response = await fetch("/api/auth/password/login", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  });
  if (!response.ok) {
    const code = response.status === 429 ? "AUTH_RATE_LIMITED"
      : response.status >= 500 ? "NETWORK_ERROR" : "INVALID_CREDENTIALS";
    throw new ApiRequestError(response.status, code);
  }
  const result = await refreshBrowserAuthSession({ broadcastLogin: true });
  if (result.status !== "authenticated") throw new ApiRequestError(401, "AUTH_SESSION_MISSING");
}

export async function completeGoogleOAuth(): Promise<AuthResult> {
  const result = await refreshBrowserAuthSession({ broadcastLogin: true });
  const session = result.status === "authenticated" ? result.session : null;
  return { session, user: session?.user ?? null, verificationRequired: false };
}

export async function signOut(): Promise<void> {
  const session = getBrowserAuthSession();
  const headers = new Headers();
  if (session) headers.set("X-NovelOS-CSRF", session.csrfToken);
  try {
    const response = await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      headers,
    });
    if (!response.ok) throw new ApiRequestError(response.status, "AUTH_LOGOUT_REVOCATION_FAILED");
  } finally {
    clearBrowserAuthSession();
    publishAuthEvent("logout");
  }
}

export async function updateProfile(
  input: UpdateProfileInput,
): Promise<AuthUser> {
  return authenticatedApiRequest<AuthUser>("/auth/me", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}


export async function uploadProfileImage(file: File): Promise<AuthUser> {
  const body = new FormData();
  body.append("file", file);
  return authenticatedApiRequest<AuthUser>("/auth/me/avatar", {
    method: "POST",
    body,
  });
}

export async function requestAuthorAccess(): Promise<{
  status: "PENDING" | "ALREADY_AUTHORIZED";
}> {
  return authenticatedApiRequest("/auth/me/author-access-request", {
    method: "POST",
  });
}

async function bffRequest(
  pathname: string,
  init: RequestInit,
  requiresSession: boolean,
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (requiresSession) headers.set("X-NovelOS-Session-Required", "1");
  const session = getBrowserAuthSession();
  if (session && isStateChanging(init.method ?? "GET")) {
    headers.set("X-NovelOS-CSRF", session.csrfToken);
  }
  if (
    init.body != null &&
    !(typeof FormData !== "undefined" && init.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(
    `/api/novelos${pathname.startsWith("/") ? pathname : `/${pathname}`}`,
    { ...init, headers, credentials: "same-origin" },
  );
  if (response.headers.get("X-NovelOS-Auth-Refresh") === "1") {
    void refreshBrowserAuthSession();
  }
  if (requiresSession && response.status === 401) {
    clearBrowserAuthSession();
    publishAuthEvent("logout");
  }
  return response;
}

function isStateChanging(method: string): boolean {
  return !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());
}

async function parseResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!response.ok) {
    const code =
      typeof payload?.code === "string"
        ? payload.code
        : typeof payload?.message === "string"
          ? payload.message
          : `AUTH_HTTP_${response.status}`;
    const message =
      typeof payload?.message === "string" ? payload.message : code;
    throw new ApiRequestError(response.status, code, message);
  }
  if (response.status === 204) return undefined as T;
  return payload as T;
}
