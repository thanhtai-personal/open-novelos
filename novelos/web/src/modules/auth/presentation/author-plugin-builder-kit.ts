import authorPluginManifest from "@/modules/auth/presentation/assets/novelos-author-plugin.json";

export const AUTHOR_SKILLS_BUNDLE_VERSION = authorPluginManifest.version;
export const OPENAI_PLUGIN_VERSION = "1.0.0";

export const AUTHOR_PLUGIN_CREATOR_PROMPT = `PRIVATE DEVELOPMENT/SMOKE TEST ONLY — not the App Directory submission artifact. @plugin-creator create a NovelOS app-backed private plugin for ChatGPT and Codex using my already registered NovelOS ChatGPT app connection (paste its plugin_asdk_app... technical ID here). Reference that existing connection through the plugin's .app.json and apps manifest field. Do not add a second MCP server in mcp.json or .mcp.json. Use the attached focused NovelOS skills bundle as provided. Do not bundle OAuth tokens, passwords, API keys, or any other credentials. For public review, do not submit this private package; use the production remote MCP URL directly in the With MCP submission and upload the reviewed skill snapshot there.`;

export function resolveAuthorMcpUrl(): string {
  const configured = import.meta.env.VITE_NOVELOS_API_BASE_URL?.trim();
  if (!configured) return "https://example.com/api/v1/mcp";
  const normalized = configured.replace(/\/+$/u, "");
  if (normalized.endsWith("/api/v1")) return `${normalized}/mcp`;
  return `${normalized}/api/v1/mcp`;
}
