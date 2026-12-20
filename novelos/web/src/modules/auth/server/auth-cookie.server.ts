import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

// Rolling 30-day browser session. A successful access-token refresh writes
// these cookies again, while logout and rejected refresh credentials clear them.
const REFRESH_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const OAUTH_MAX_AGE_SECONDS = 60 * 10;

export type AuthCookieNames = { access: string; refresh: string; csrf: string; oauth: string };
export type ServerAuthTokens = { accessToken: string; refreshToken: string; expiresAt: number };
export type OAuthCookieState = { state: string; returnTo: string; storage: Record<string, string> };

function isProduction(): boolean {
  return import.meta.env.PROD || process.env.NODE_ENV === "production";
}

export function authCookieNames(): AuthCookieNames {
  const prefix = isProduction() ? "__Host-" : "";
  return {
    access: `${prefix}novelos-auth-access`,
    refresh: `${prefix}novelos-auth-refresh`,
    csrf: `${prefix}novelos-auth-csrf`,
    oauth: `${prefix}novelos-auth-oauth`,
  };
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    try { return decodeURIComponent(part.slice(separator + 1).trim()); } catch { return null; }
  }
  return null;
}

function serializeCookie(name: string, value: string, maxAgeSeconds: number): string {
  const attributes = [
    `${name}=${encodeURIComponent(value)}`, "Path=/", "HttpOnly", "SameSite=Lax",
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (isProduction()) attributes.push("Secure");
  return attributes.join("; ");
}

export function appendAuthCookies(headers: Headers, tokens: ServerAuthTokens, csrfToken: string): void {
  const names = authCookieNames();
  const nowSeconds = Math.floor(Date.now() / 1000);
  headers.append("Set-Cookie", serializeCookie(names.access, tokens.accessToken, tokens.expiresAt - nowSeconds));
  headers.append("Set-Cookie", serializeCookie(names.refresh, tokens.refreshToken, REFRESH_MAX_AGE_SECONDS));
  headers.append("Set-Cookie", serializeCookie(names.csrf, csrfToken, REFRESH_MAX_AGE_SECONDS));
}

export function clearAuthCookies(headers: Headers): void {
  const names = authCookieNames();
  for (const name of [names.access, names.refresh, names.csrf, names.oauth]) {
    headers.append("Set-Cookie", serializeCookie(name, "", 0));
  }
}

export function createCsrfToken(): string { return randomBytes(32).toString("base64url"); }

export function safeTokenEquals(left: string | null, right: string | null): boolean {
  if (!left || !right) return false;
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function refreshTokenFingerprint(refreshToken: string): string {
  return createHash("sha256").update(refreshToken).digest("hex");
}

export function writeOAuthCookie(headers: Headers, value: OAuthCookieState): void {
  const encoded = Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
  headers.append("Set-Cookie", serializeCookie(authCookieNames().oauth, encoded, OAUTH_MAX_AGE_SECONDS));
}

export function readOAuthCookie(request: Request): OAuthCookieState | null {
  const encoded = readCookie(request, authCookieNames().oauth);
  if (!encoded) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as Partial<OAuthCookieState>;
    if (typeof parsed.state !== "string" || typeof parsed.returnTo !== "string" || !parsed.storage || typeof parsed.storage !== "object") return null;
    const storage: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed.storage)) if (typeof value === "string") storage[key] = value;
    return { state: parsed.state, returnTo: parsed.returnTo, storage };
  } catch { return null; }
}

export function clearOAuthCookie(headers: Headers): void {
  headers.append("Set-Cookie", serializeCookie(authCookieNames().oauth, "", 0));
}
