import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

function moduleUrl(code) {
  return `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
}

const stubs = {
  "@supabase/supabase-js": "export const createClient = () => globalThis.__testAuthClient;",
  "@/modules/auth/server/auth-cookie.server": `
    export const authCookieNames = () => ({ csrf: "csrf", access: "access", refresh: "refresh" });
    export const readCookie = (request, name) => request.headers.get("cookie")?.match(new RegExp(name + "=([^;]+)"))?.[1] ?? null;
    export const safeTokenEquals = (left, right) => !!left && left === right;
    export const clearOAuthCookie = () => {}; export const readOAuthCookie = () => null;
    export const writeOAuthCookie = () => {};
    export const clearEmailFlowCookie = () => {}; export const readEmailFlowCookie = () => null;
    export const writeEmailFlowCookie = () => {};
  `,
  "@/modules/auth/server/auth-session.server": `
    export const canonicalWebOrigin = () => "http://localhost";
    export const resolveServerSession = async () => ({ accessToken: "access-token" });
    export const novelOsServerApiV1Url = () => "http://api.local/v1";
    export const clearServerSession = (headers) => headers.append("Set-Cookie", "refresh=; Path=/; Max-Age=0");
    export const authSessionErrorResponse = () => Response.json({ code: "AUTH_SESSION_MISSING" }, { status: 401 });
    export const createServerSession = async (headers) => { headers.append("Set-Cookie", "access=opaque; HttpOnly"); return { authenticated: true, csrfToken: "csrf-token" }; };
  `,
  "@/modules/auth/server/novelos-api-proxy.server": "export const proxyNovelOsRequest = async () => new Response();",
  "@/shared/config/selected-supabase-project.server": "export const selectedWebSupabaseProject = () => ({});",
};

let source = await readFile(new URL("./auth-bff.server.ts", import.meta.url), "utf8");
for (const [specifier, code] of Object.entries(stubs)) {
  source = source.replace(`from "${specifier}"`, `from "${moduleUrl(code)}"`);
}
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { handleAuthBffRequest } = await import(moduleUrl(compiled));

function logoutRequest() {
  return new Request("http://localhost/api/auth/logout", { method: "POST", headers: {
    origin: "http://localhost", cookie: "csrf=csrf-token; access=access-token",
    "x-novelos-csrf": "csrf-token",
  } });
}

test("logout clears cookies and reports an upstream revocation failure", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, { status: 503 });
  try {
    const response = await handleAuthBffRequest(logoutRequest());
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { code: "AUTH_LOGOUT_REVOCATION_FAILED" });
    assert.match(response.headers.get("set-cookie"), /Max-Age=0/u);
  } finally { globalThis.fetch = originalFetch; }
});

test("logout returns success only after upstream revocation succeeds", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, { status: 200 });
  try {
    const response = await handleAuthBffRequest(logoutRequest());
    assert.equal(response.status, 204);
    assert.match(response.headers.get("set-cookie"), /Max-Age=0/u);
  } finally { globalThis.fetch = originalFetch; }
});

test("a new Google login asks the browser to select an account", async () => {
  let options;
  globalThis.__testAuthClient = { auth: { signInWithOAuth: async (input) => {
    options = input.options;
    return { data: { url: "https://accounts.google.com/" }, error: null };
  } } };
  try {
    const response = await handleAuthBffRequest(new Request("http://localhost/api/auth/oauth/google/start"));
    assert.equal(response.status, 302);
    assert.equal(options.queryParams.prompt, "select_account");
  } finally { delete globalThis.__testAuthClient; }
});

test("password login creates BFF cookies and returns no Supabase tokens", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ session: { access_token: "secret-access", refresh_token: "secret-refresh", expires_at: 9999999999 } });
  try {
    const response = await handleAuthBffRequest(new Request("http://localhost/api/auth/password/login", {
      method: "POST",
      headers: { origin: "http://localhost", "content-type": "application/json" },
      body: JSON.stringify({ identifier: "reviewer_1", password: "long-test-password" }),
    }));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("set-cookie"), /HttpOnly/u);
    assert.deepEqual(await response.json(), { authenticated: true, csrfToken: "csrf-token" });
  } finally { globalThis.fetch = originalFetch; }
});

test("password login rejects a cross-origin request before contacting the API", async () => {
  const response = await handleAuthBffRequest(new Request("http://localhost/api/auth/password/login", {
    method: "POST",
    headers: { origin: "https://attacker.example", "content-type": "application/json" },
    body: JSON.stringify({ identifier: "reviewer_1", password: "long-test-password" }),
  }));
  assert.equal(response.status, 403);
});

test("self-service password registration and recovery are not exposed", async () => {
  for (const path of ["/api/auth/password/register", "/api/auth/password/forgot", "/api/auth/password/reset"]) {
    const response = await handleAuthBffRequest(new Request("http://localhost" + path, {
      method: "POST", headers: { origin: "http://localhost", "content-type": "application/json" },
      body: JSON.stringify({ email: "author@example.com", password: "examplepassword123" }),
    }));
    assert.equal(response.status, 404, path);
  }
});
