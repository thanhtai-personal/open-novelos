import { authCookieNames, readCookie } from "@/modules/auth/server/auth-cookie.server";
import {
  authSessionErrorResponse,
  clearServerSession,
  forceRefreshServerSession,
  novelOsServerApiV1Url,
  resolveServerSession,
} from "@/modules/auth/server/auth-session.server";

const MAX_PROXY_BODY_BYTES = 12 * 1024 * 1024;
const SESSION_REQUIRED_HEADER = "x-novelos-session-required";
const CSRF_HEADER = "x-novelos-csrf";

const HOP_BY_HOP_HEADER_NAMES = [
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
] as const;
// `fetch` may decode a response body and always creates the forwarded request
// body, so the next hop must calculate these values from the body it receives.
const BODY_REPRESENTATION_HEADER_NAMES = [
  "content-encoding",
  "content-length",
] as const;
const INTERNAL_AUTH_CONTROL_HEADER_NAMES = [
  SESSION_REQUIRED_HEADER,
  CSRF_HEADER,
] as const;

const REQUEST_HEADERS_NOT_FORWARDED = new Set([
  "authorization",
  "cookie",
  "host",
  "forwarded",
  ...HOP_BY_HOP_HEADER_NAMES,
  ...BODY_REPRESENTATION_HEADER_NAMES,
  ...INTERNAL_AUTH_CONTROL_HEADER_NAMES,
]);
const RESPONSE_HEADERS_NOT_FORWARDED = new Set([
  "set-cookie",
  ...HOP_BY_HOP_HEADER_NAMES,
  ...BODY_REPRESENTATION_HEADER_NAMES,
]);

export async function proxyNovelOsRequest(request: Request): Promise<Response> {
  const requestUrl = new URL(request.url);
  const suffix = requestUrl.pathname.slice("/api/novelos".length) || "/";
  const upstreamUrl = new URL(`${novelOsServerApiV1Url()}${suffix}`);
  upstreamUrl.search = requestUrl.search;

  const responseHeaders = new Headers();
  const sessionRequired = request.headers.get(SESSION_REQUIRED_HEADER) === "1";
  const names = authCookieNames();
  const hasSessionCookie = Boolean(
    readCookie(request, names.access) || readCookie(request, names.refresh),
  );

  let accessToken: string | null = null;
  if (sessionRequired || hasSessionCookie) {
    try {
      const resolved = await resolveServerSession(request, responseHeaders);
      accessToken = resolved.accessToken;
      if (resolved.refreshed) {
        responseHeaders.set("X-NovelOS-Auth-Refresh", "1");
      }
    } catch (error) {
      if (sessionRequired) {
        return authSessionErrorResponse(error, responseHeaders);
      }
    }
  }

  const body = await readBoundedBody(request);
  if (body instanceof Response) return body;
  const upstreamHeaders = copyRequestHeaders(request.headers);
  upstreamHeaders.set("x-registration-site", "novelos");
  if (accessToken) {
    upstreamHeaders.set("Authorization", `Bearer ${accessToken}`);
  }

  let upstream = await fetchUpstream(
    upstreamUrl,
    request.method,
    upstreamHeaders,
    body,
  );
  if (upstream instanceof Error) {
    return Response.json(
      { code: "NOVELOS_UPSTREAM_UNAVAILABLE" },
      { status: 502, headers: responseHeaders },
    );
  }

  if (accessToken && upstream.status === 401) {
    try {
      const refreshedAccessToken = await forceRefreshServerSession(
        request,
        responseHeaders,
      );
      responseHeaders.set("X-NovelOS-Auth-Refresh", "1");
      upstreamHeaders.set(
        "Authorization",
        `Bearer ${refreshedAccessToken}`,
      );
      upstream = await fetchUpstream(
        upstreamUrl,
        request.method,
        upstreamHeaders,
        body,
      );
      if (upstream instanceof Error) {
        return Response.json(
          { code: "NOVELOS_UPSTREAM_UNAVAILABLE" },
          { status: 502, headers: responseHeaders },
        );
      }
      if (upstream.status === 401) {
        clearServerSession(responseHeaders);
      }
    } catch (error) {
      return authSessionErrorResponse(error, responseHeaders);
    }
  }

  const outgoingHeaders = copyResponseHeaders(
    upstream.headers,
    responseHeaders,
  );
  if (accessToken) outgoingHeaders.set("Cache-Control", "no-store");
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: outgoingHeaders,
  });
}

async function fetchUpstream(
  url: URL,
  method: string,
  headers: Headers,
  body: ArrayBuffer | undefined,
): Promise<Response | Error> {
  try {
    return await fetch(url, { method, headers, body });
  } catch (error) {
    return error instanceof Error ? error : new Error("UPSTREAM_UNAVAILABLE");
  }
}

async function readBoundedBody(
  request: Request,
): Promise<ArrayBuffer | undefined | Response> {
  if (request.method === "GET" || request.method === "HEAD") {
    return undefined;
  }
  const declaredLength = Number(request.headers.get("content-length"));
  if (
    Number.isFinite(declaredLength) &&
    declaredLength > MAX_PROXY_BODY_BYTES
  ) {
    return Response.json({ code: "REQUEST_TOO_LARGE" }, { status: 413 });
  }
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_PROXY_BODY_BYTES) {
    return Response.json({ code: "REQUEST_TOO_LARGE" }, { status: 413 });
  }
  return body;
}

function copyRequestHeaders(source: Headers): Headers {
  const headers = new Headers();
  source.forEach((value, key) => {
    const lowerKey = key.toLowerCase();
    if (
      REQUEST_HEADERS_NOT_FORWARDED.has(lowerKey) ||
      lowerKey.startsWith("x-forwarded-")
    ) {
      return;
    }
    headers.set(key, value);
  });
  return headers;
}

function copyResponseHeaders(source: Headers, base: Headers): Headers {
  const headers = new Headers(base);
  source.forEach((value, key) => {
    if (!RESPONSE_HEADERS_NOT_FORWARDED.has(key.toLowerCase())) {
      headers.set(key, value);
    }
  });
  return headers;
}
