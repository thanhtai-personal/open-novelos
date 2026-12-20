import path from "node:path";
import { readJsonFile, resolveWorkspaceProject, writeJsonAtomic } from "@/shared/server/project-workspace";
import { AI_ROUTE_META, NOVEL_OS_MODEL_POOL, OPTIMAL_AI_ROUTING, type AiRoutingKey, type AiRoutingMap, type AiRoutingSettingsView, type NovelOsLocalModel } from "@/modules/studio/domain/ai-routing";

function normalizeBaseUrl(value: string) {
  const url = new URL(value.trim());
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error("OLLAMA_URL_INVALID");
  return url.toString().replace(/\/$/, "");
}

function routeFromConfig(config: Record<string, any>, key: AiRoutingKey) {
  const current = config.ai?.routing?.[key] ?? {};
  const fallback = OPTIMAL_AI_ROUTING[key];
  const model = NOVEL_OS_MODEL_POOL.includes(current.model) ? current.model as NovelOsLocalModel : fallback.model;
  return {
    model,
    numCtx: Math.max(2048, Math.min(65536, Number(current.numCtx ?? fallback.numCtx))),
    temperature: Math.max(0, Math.min(2, Number(current.temperature ?? fallback.temperature))),
  };
}

async function inspectOllama(baseUrl: string) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`${baseUrl}/api/tags`, { signal: controller.signal });
    const raw = await response.text();
    if (!response.ok) return { online: false, installedModels: [] as string[], error: `HTTP ${response.status}: ${raw.slice(0, 240)}` };
    const payload = JSON.parse(raw) as { models?: Array<{ name?: string }> };
    return { online: true, installedModels: (payload.models ?? []).map((row) => String(row.name ?? "")).filter(Boolean) };
  } catch (caught) {
    const cause = caught && typeof caught === "object" && "cause" in caught ? (caught as any).cause : null;
    return { online: false, installedModels: [] as string[], error: String(cause?.code ?? "FETCH_FAILED") + ": " + String(cause?.message ?? (caught instanceof Error ? caught.message : caught)) };
  } finally { clearTimeout(timer); }
}

export async function getAiRoutingSettingsServer(projectId: string): Promise<AiRoutingSettingsView> {
  const { project, root } = await resolveWorkspaceProject(projectId);
  const configFile = path.join(root, project.runtimeRoot || ".novelos", "config", "novel-os.json");
  const config = await readJsonFile<Record<string, any>>(configFile, {});
  const baseUrl = normalizeBaseUrl(String(config.ai?.providers?.ollama?.baseUrl ?? "http://127.0.0.1:11434"));
  const routes = Object.fromEntries(AI_ROUTE_META.map(({ key }) => [key, routeFromConfig(config, key)])) as AiRoutingMap;
  const status = await inspectOllama(baseUrl);
  return { baseUrl, routes, ...status };
}

export async function saveAiRoutingSettingsServer(projectId: string, baseUrlInput: string, routes: AiRoutingMap) {
  const { project, root } = await resolveWorkspaceProject(projectId);
  const configFile = path.join(root, project.runtimeRoot || ".novelos", "config", "novel-os.json");
  const config = await readJsonFile<Record<string, any>>(configFile, {});
  const baseUrl = normalizeBaseUrl(baseUrlInput);
  const safeRoutes = {} as AiRoutingMap;
  for (const { key } of AI_ROUTE_META) {
    const row = routes[key];
    if (!row || !NOVEL_OS_MODEL_POOL.includes(row.model)) throw new Error(`Model không thuộc bộ 3 NovelOS cho tác vụ ${key}.`);
    safeRoutes[key] = {
      model: row.model,
      numCtx: Math.max(2048, Math.min(65536, Math.round(Number(row.numCtx)))),
      temperature: Math.max(0, Math.min(2, Number(row.temperature))),
    };
  }
  config.ai = config.ai ?? {};
  config.ai.defaultProvider = "ollama";
  config.ai.providers = config.ai.providers ?? {};
  config.ai.providers.ollama = {
    ...(config.ai.providers.ollama ?? {}),
    baseUrl,
    model: safeRoutes.chapterSeed.model,
    numCtx: safeRoutes.chapterSeed.numCtx,
    temperature: safeRoutes.chapterSeed.temperature,
  };
  config.ai.routing = Object.fromEntries(Object.entries(safeRoutes).map(([key, row]) => [key, { provider: "ollama", ...row }]));
  await writeJsonAtomic(configFile, config);
  return getAiRoutingSettingsServer(projectId);
}
