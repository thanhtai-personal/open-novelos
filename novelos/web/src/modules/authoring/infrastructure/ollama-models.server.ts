import { assertLocalMode } from "@/modules/authoring/infrastructure/authoring-local-mode.server";
import { normalizeOllamaModelNames } from "@/modules/authoring/domain/ollama-model-list.mjs";
import { resolveWorkspaceProject } from "@/shared/server/project-workspace";

export async function inspectOllama(baseUrl: string, selectedModel: string) {
  const normalized = baseUrl.replace(/\/+$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5_000);
  try {
    const response = await fetch(`${normalized}/api/tags`, { method: "GET", signal: controller.signal });
    const raw = await response.text();
    if (!response.ok) {
      return { available: false, modelInstalled: false, models: [] as string[], error: `Ollama HTTP ${response.status}: ${raw.slice(0, 300)}` };
    }
    const models = normalizeOllamaModelNames(JSON.parse(raw));
    const modelInstalled = models.includes(selectedModel) || models.some((name) => name.split(":")[0] === selectedModel.split(":")[0]);
    return { available: true, modelInstalled, models };
  } catch (caught) {
    const cause = caught && typeof caught === "object" && "cause" in caught ? caught.cause : null;
    const causeCode = cause && typeof cause === "object" && "code" in cause ? String(cause.code) : "";
    const causeMessage = cause && typeof cause === "object" && "message" in cause ? String(cause.message) : "";
    const error = caught instanceof Error && caught.name === "AbortError"
      ? "Hết thời gian chờ Ollama sau 5 giây."
      : causeCode
        ? `${causeCode}: ${causeMessage || (caught instanceof Error ? caught.message : "Không kết nối được Ollama")}`
        : caught instanceof Error ? caught.message : "Không kết nối được Ollama";
    return { available: false, modelInstalled: false, models: [] as string[], error };
  } finally {
    clearTimeout(timer);
  }
}

export async function scanOllamaModelsServer(projectId: string, baseUrlInput: string) {
  assertLocalMode();
  await resolveWorkspaceProject(projectId);

  let parsed: URL;
  try {
    parsed = new URL(baseUrlInput.trim());
  } catch {
    throw new Error("Địa chỉ Ollama không hợp lệ.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Địa chỉ Ollama phải dùng HTTP hoặc HTTPS.");
  }
  const baseUrl = parsed.toString().replace(/\/+$/, "");
  const result = await inspectOllama(baseUrl, "");
  return {
    baseUrl,
    available: result.available,
    models: result.models,
    ...(result.error ? { error: result.error } : {}),
  };
}
