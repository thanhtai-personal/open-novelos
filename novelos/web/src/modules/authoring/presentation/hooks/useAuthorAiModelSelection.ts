import { useEffect, useMemo, useState } from "react";
import type { AiLocalCredentials, AiModelOption, AiSettingsView, AuthoringProvider } from "@/modules/authoring/domain/authoring.types";
import { aiCredentialsService } from "@/modules/authoring/services/ai-credentials.service";

const AUTHOR_MODEL_STORAGE = "novelos:author-ai-model:v1";

function aiModelId(provider: AuthoringProvider, model: string) { return `${provider}::${model}`; }

function compactModelName(model: string) {
  const hf = model.match(/^hf\.co\/[^/]+\/(.+)$/i)?.[1] ?? model;
  return hf.length > 52 ? `${hf.slice(0, 49)}…` : hf;
}

function buildAiModelOptions(view: AiSettingsView | null, credentials: AiLocalCredentials): AiModelOption[] {
  if (!view) return [];
  const rows: AiModelOption[] = [];
  const installed = view.ollama.models.length ? view.ollama.models : [view.ollama.model].filter(Boolean);
  for (const model of [...new Set(installed)]) {
    rows.push({ id: aiModelId("ollama", model), provider: "ollama", model, label: `Ollama - ${compactModelName(model)}` });
  }
  if (credentials.openaiApiKey.trim()) rows.push({ id: aiModelId("openai", view.openai.model), provider: "openai", model: view.openai.model, label: `OpenAI - ${view.openai.model}` });
  if (credentials.anthropicApiKey.trim()) rows.push({ id: aiModelId("anthropic", view.anthropic.model), provider: "anthropic", model: view.anthropic.model, label: `Claude - ${view.anthropic.model}` });
  return rows;
}

function defaultAuthorModelId(options: AiModelOption[]) {
  return options.find((row) => row.provider === "ollama" && row.model.includes("EVA-Qwen2.5"))?.id
    ?? options.find((row) => row.provider === "ollama" && row.model.includes("HighIQ"))?.id
    ?? options[0]?.id
    ?? "";
}

export function useAuthorAiModelSelection(projectId: string, aiSettings: AiSettingsView | null) {
  const [credentials, setCredentials] = useState<AiLocalCredentials>(aiCredentialsService.empty);
  const [selectedModelId, setSelectedModelId] = useState("");

  useEffect(() => {
    if (!projectId || typeof window === "undefined") return;
    const refresh = () => setCredentials(aiCredentialsService.read(projectId));
    refresh();
    window.addEventListener(aiCredentialsService.changedEvent, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(aiCredentialsService.changedEvent, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [projectId]);

  const modelOptions = useMemo(() => buildAiModelOptions(aiSettings, credentials), [aiSettings, credentials]);

  useEffect(() => {
    if (!modelOptions.length) { setSelectedModelId(""); return; }
    if (modelOptions.some((row) => row.id === selectedModelId)) return;
    let saved = "";
    try { saved = window.localStorage.getItem(`${AUTHOR_MODEL_STORAGE}:${projectId}`) ?? ""; } catch { /* storage có thể bị chặn */ }
    setSelectedModelId(modelOptions.some((row) => row.id === saved) ? saved : defaultAuthorModelId(modelOptions));
  }, [modelOptions, projectId, selectedModelId]);

  useEffect(() => {
    if (!selectedModelId) return;
    try { window.localStorage.setItem(`${AUTHOR_MODEL_STORAGE}:${projectId}`, selectedModelId); } catch { /* giữ selection trong state */ }
  }, [projectId, selectedModelId]);

  return { credentials, modelOptions, selectedModelId, setSelectedModelId };
}
