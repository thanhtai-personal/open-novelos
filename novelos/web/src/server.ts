import { handleAuthBffRequest } from "@/modules/auth/server/auth-bff.server";
import { resolveNovelOsApiBaseUrl } from "@/shared/config/novelos-api-url";
import { createAiCrawlerLandingResponse, shouldServeAiCrawlerLanding, varyResponseByUserAgent } from "@/shared/security/ai-crawler-landing.mjs";
import { buildContentSecurityPolicy } from "@/shared/security/content-security-policy.mjs";
import { selectedWebSupabaseProject } from "@/shared/config/selected-supabase-project.server";
import { addCspNonceMeta, addNonceToContentSecurityPolicy, addNonceToInlineScripts } from "@/shared/security/server-response-security.mjs";

type ServerEntry = { fetch: (request: Request, options?: { context?: { nonce?: string } }) => Promise<Response> | Response };
let serverEntryPromise: Promise<ServerEntry> | undefined;

async function preloadServerFunctions() {
  await Promise.all([
    import("@/modules/authoring/infrastructure/authoring.functions"),
    import("@/modules/authoring/infrastructure/content-versions.functions"),
    import("@/modules/publishing/infrastructure/publishing.functions"),
    import("@/modules/studio/infrastructure/ai-jobs.functions"),
    import("@/modules/studio/infrastructure/ai-routing.functions"),
    import("@/modules/studio/infrastructure/chapter-registry.functions"),
    import("@/modules/studio/infrastructure/knowledge.functions"),
    import("@/modules/studio/infrastructure/story-graph-editor.functions"),
    import("@/modules/studio/infrastructure/studio.functions"),
  ]);
}
async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) serverEntryPromise = Promise.all([preloadServerFunctions(), import("@tanstack/react-start/server-entry")]).then(([, module]) => (module.default ?? module) as ServerEntry);
  return serverEntryPromise;
}
function createCspNonce() { return globalThis.crypto.randomUUID().replaceAll("-", ""); }

async function secureResponse(request: Request, response: Response, nonce: string) {
  const headers = new Headers(response.headers);
  const contentSecurityPolicy = headers.get("Content-Security-Policy") ?? buildContentSecurityPolicy({
    apiBaseUrl: resolveNovelOsApiBaseUrl(import.meta.env.VITE_NOVELOS_API_BASE_URL),
    supabaseUrl: selectedWebSupabaseProject().url,
    production: import.meta.env.PROD,
  });
  headers.set("Content-Security-Policy", addNonceToContentSecurityPolicy(contentSecurityPolicy, nonce));
  const contentType = headers.get("Content-Type") ?? "";
  if (request.method === "HEAD" || !contentType.includes("text/html")) return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  const html = await response.text();
  headers.delete("Content-Length");
  return new Response(addCspNonceMeta(addNonceToInlineScripts(html, nonce), nonce), { status: response.status, statusText: response.statusText, headers });
}

export default {
  async fetch(request: Request) {
    const nonce = createCspNonce();
    const bffResponse = await handleAuthBffRequest(request);
    if (bffResponse) return secureResponse(request, bffResponse, nonce);
    if (shouldServeAiCrawlerLanding(request)) return secureResponse(request, createAiCrawlerLandingResponse(request.method), nonce);
    const handler = await getServerEntry();
    const response = await handler.fetch(request, { context: { nonce } });
    const securedResponse = await secureResponse(request, response, nonce);
    const isLandingRequest = (request.method === "GET" || request.method === "HEAD") && new URL(request.url).pathname === "/";
    return isLandingRequest ? varyResponseByUserAgent(securedResponse) : securedResponse;
  },
};
