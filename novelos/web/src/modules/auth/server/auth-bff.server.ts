import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { authCookieNames, clearOAuthCookie, readCookie, readOAuthCookie, safeTokenEquals, writeOAuthCookie } from "@/modules/auth/server/auth-cookie.server";
import { createServerSession, authSessionErrorResponse, canonicalWebOrigin, clearServerSession, novelOsServerApiV1Url, resolveServerSession } from "@/modules/auth/server/auth-session.server";
import { proxyNovelOsRequest } from "@/modules/auth/server/novelos-api-proxy.server";
import { selectedWebSupabaseProject } from "@/shared/config/selected-supabase-project.server";

type AuthStorage = { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem(key: string): void };
const CSRF_HEADER = "x-novelos-csrf";

export async function handleAuthBffRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname.startsWith("/api/novelos/")) {
    if (isStateChanging(request.method) && hasAuthCookies(request)) {
      const failure = validateCsrf(request);
      if (failure) return failure;
    }
    return proxyNovelOsRequest(request);
  }
  if (!url.pathname.startsWith("/api/auth/")) return null;
  if (url.pathname === "/api/auth/oauth/google/start" && request.method === "GET") return startGoogleOAuth(request);
  if (url.pathname === "/api/auth/oauth/callback" && request.method === "GET") return completeGoogleOAuth(request);
  if (url.pathname === "/api/auth/password/login" && request.method === "POST") return passwordLogin(request);
  if (url.pathname === "/api/auth/session" && request.method === "GET") return getBrowserSession(request);
  if (url.pathname === "/api/auth/logout" && request.method === "POST") {
    const failure = validateCsrf(request);
    return failure ?? logout(request);
  }
  return Response.json({ code: "NOT_FOUND" }, { status: 404 });
}

async function passwordLogin(request: Request): Promise<Response> {
  const headers = noStoreHeaders();
  const failure = hasAuthCookies(request) ? validateCsrf(request) : validateOrigin(request);
  if (failure) return failure;
  const body = await readAuthJson(request);
  if (body instanceof Response) return body;
  const identifier = body.identifier;
  const password = body.password;
  if (typeof identifier !== "string" || identifier.length > 254 ||
      !/^(?:[^\s@]+@[^\s@]+\.[^\s@]+|[a-z][a-z0-9_]{2,31})$/iu.test(identifier) ||
      typeof password !== "string" || password.length < 8 || password.length > 1024) {
    return Response.json({ code: "INVALID_LOGIN_INPUT" }, { status: 400, headers });
  }
  try {
    const upstream = await fetch(`${novelOsServerApiV1Url()}/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-registration-site": "novelos" },
      body: JSON.stringify({ identifier, password }),
    });
    if (!upstream.ok) {
      // Only genuine credential rejections read as invalid credentials; a missing
      // or misconfigured upstream (e.g. 404 from a stale API URL) is unavailable.
      const status = upstream.status === 429
        ? 429
        : [400, 401, 403].includes(upstream.status) ? 401 : 502;
      return Response.json(
        { code: status === 429 ? "AUTH_RATE_LIMITED" : status === 502 ? "AUTH_UPSTREAM_UNAVAILABLE" : "AUTH_INVALID_CREDENTIALS" },
        { status, headers },
      );
    }
    const payload = await upstream.json() as { session?: { access_token?: string; refresh_token?: string; expires_at?: number } };
    if (!payload.session?.access_token || !payload.session.refresh_token) {
      return Response.json({ code: "AUTH_UPSTREAM_INVALID" }, { status: 502, headers });
    }
    const browserSession = await createServerSession(headers, {
      accessToken: payload.session.access_token,
      refreshToken: payload.session.refresh_token,
      expiresAt: payload.session.expires_at ?? null,
    });
    return Response.json(browserSession, { headers });
  } catch (error) {
    return authSessionErrorResponse(error, headers);
  }
}

async function readAuthJson(request: Request): Promise<Record<string, unknown> | Response> {
  if (!request.body) return Response.json({ code: "INVALID_AUTH_INPUT" }, { status: 400 });
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 4096) return Response.json({ code: "REQUEST_TOO_LARGE" }, { status: 413 });
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    const text = new TextDecoder().decode(Buffer.concat(chunks));
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch { /* malformed JSON */ }
  return Response.json({ code: "INVALID_AUTH_INPUT" }, { status: 400 });
}

async function getBrowserSession(request: Request): Promise<Response> {
  const headers = noStoreHeaders();
  try {
    const resolved = await resolveServerSession(request, headers);
    if (resolved.refreshed) headers.set("X-NovelOS-Auth-Refresh", "1");
    return Response.json(resolved.browserSession, { headers });
  } catch (error) {
    return authSessionErrorResponse(error, headers);
  }
}

async function startGoogleOAuth(request: Request): Promise<Response> {
  const headers = noStoreHeaders();
  try {
    const url = new URL(request.url);
    const returnTo = safeReturnTo(url.searchParams.get("returnTo") ?? "/", canonicalWebOrigin(request));
    if (!returnTo) return Response.json({ code: "INVALID_RETURN_TO" }, { status: 400, headers });
    const state = randomBytes(24).toString("base64url");
    const storageData: Record<string, string> = {};
    const client = supabaseServerClient(recordStorage(storageData));
    const callback = new URL("/api/auth/oauth/callback", canonicalWebOrigin(request));
    callback.searchParams.set("state", state);
    const { data, error } = await client.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: callback.toString(), skipBrowserRedirect: true,
        queryParams: { prompt: "select_account" } },
    });
    if (error || !data.url) return Response.json({ code: "OAUTH_START_FAILED" }, { status: 502, headers });
    writeOAuthCookie(headers, { state, returnTo, storage: storageData });
    headers.set("Location", data.url);
    return new Response(null, { status: 302, headers });
  } catch {
    return Response.json({ code: "AUTH_CONFIGURATION_ERROR" }, { status: 503, headers });
  }
}

async function completeGoogleOAuth(request: Request): Promise<Response> {
  const headers = noStoreHeaders();
  const url = new URL(request.url);
  const stored = readOAuthCookie(request);
  clearOAuthCookie(headers);
  if (!stored || !safeTokenEquals(stored.state, url.searchParams.get("state"))) {
    return Response.json({ code: "OAUTH_STATE_INVALID" }, { status: 400, headers });
  }
  const code = url.searchParams.get("code");
  if (!code) return Response.json({ code: "OAUTH_CODE_MISSING" }, { status: 400, headers });
  try {
    const client = supabaseServerClient(recordStorage(stored.storage));
    const flowId = url.searchParams.get("sb_flow_id");
    const { data, error } = await client.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (error || !data.session) return Response.json({ code: "OAUTH_EXCHANGE_FAILED" }, { status: 401, headers });
    await createServerSession(headers, {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at ?? null,
    });
    headers.set("Location", stored.returnTo);
    return new Response(null, { status: 302, headers });
  } catch (error) {
    return authSessionErrorResponse(error, headers);
  }
}

async function logout(request: Request): Promise<Response> {
  const headers = noStoreHeaders();
  try {
    const resolved = await resolveServerSession(request, headers);
    const upstream = await fetch(`${novelOsServerApiV1Url()}/auth/logout`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resolved.accessToken}`,
        "x-registration-site": "novelos",
      },
    });
    if (!upstream.ok) {
      clearServerSession(headers);
      return Response.json({ code: "AUTH_LOGOUT_REVOCATION_FAILED" }, { status: 502, headers });
    }
  } catch (error) {
    const failure = authSessionErrorResponse(error, new Headers());
    if (failure.status !== 401) {
      clearServerSession(headers);
      return Response.json({ code: "AUTH_LOGOUT_REVOCATION_FAILED" }, { status: 502, headers });
    }
  }
  clearServerSession(headers);
  return new Response(null, { status: 204, headers });
}

function validateOrigin(request: Request): Response | null {
  try {
    if (request.headers.get("origin") !== canonicalWebOrigin(request)) {
      return Response.json({ code: "CSRF_ORIGIN_INVALID" }, { status: 403 });
    }
    return null;
  } catch {
    return Response.json({ code: "AUTH_CONFIGURATION_ERROR" }, { status: 503 });
  }
}

function validateCsrf(request: Request): Response | null {
  const originFailure = validateOrigin(request);
  if (originFailure) return originFailure;
  if (!safeTokenEquals(readCookie(request, authCookieNames().csrf), request.headers.get(CSRF_HEADER))) {
    return Response.json({ code: "CSRF_TOKEN_INVALID" }, { status: 403 });
  }
  return null;
}

function safeReturnTo(value: string, origin: string): string | null {
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  try {
    const target = new URL(value, origin);
    return target.origin === origin ? `${target.pathname}${target.search}${target.hash}` : null;
  } catch {
    return null;
  }
}

function hasAuthCookies(request: Request): boolean {
  const names = authCookieNames();
  return Boolean(readCookie(request, names.access) || readCookie(request, names.refresh));
}

function isStateChanging(method: string): boolean {
  return !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());
}

function noStoreHeaders(): Headers {
  return new Headers({ "Cache-Control": "no-store" });
}

function recordStorage(values: Record<string, string>): AuthStorage {
  return {
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => { values[key] = value; },
    removeItem: (key) => { delete values[key]; },
  };
}

function supabaseServerClient(storage: AuthStorage) {
  const selected = selectedWebSupabaseProject();
  return createClient(selected.url, selected.key, {
    auth: {
      persistSession: true,
      storage,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      flowType: "pkce",
    },
  });
}
