import type { AuthoringProvider } from "@/modules/authoring/domain/authoring.types";
import { authoringConfig, providerLabel } from "@/modules/authoring/infrastructure/authoring-core.server";

export type ProviderCfg = {
  provider: AuthoringProvider;
  baseUrl: string;
  model: string;
  apiKey?: string;
  numCtx?: number;
};

type ProviderUsage = {
  provider: AuthoringProvider;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
  contextUsedTokens: number | null;
  contextWindowTokens: number | null;
  contextPercent: number | null;
  totalDurationMs: number | null;
  loadDurationMs: number | null;
  languageRepaired?: boolean;
};

export async function selectedProviderConfig(projectId: string, providerOverride?: AuthoringProvider, apiKey = "", task: "writer" | "critic" | "revise" | "scenePlan" | null = null, modelOverride = ""): Promise<ProviderCfg> {
  const { config } = await authoringConfig(projectId);
  const provider = providerOverride ?? String(config.ai?.defaultProvider ?? "ollama") as AuthoringProvider;
  const row = config.ai?.providers?.[provider] ?? {};
  if (provider === "ollama") {
    const routed = task ? (config.ai?.routing?.[task] ?? {}) : {};
    return {
      provider,
      baseUrl: String(row.baseUrl ?? "http://127.0.0.1:11434"),
      model: String(modelOverride.trim() || routed.model || row.model || "qwen3.5:9b"),
      numCtx: Number(routed.numCtx ?? row.numCtx ?? 8192),
    };
  }
  if (provider === "openai") return { provider, baseUrl: String(row.baseUrl ?? "https://api.openai.com/v1"), model: String(modelOverride.trim() || row.model || "gpt-5.6"), apiKey: apiKey.trim() };
  return { provider, baseUrl: String(row.baseUrl ?? "https://api.anthropic.com/v1"), model: String(modelOverride.trim() || row.model || "claude-sonnet-4-20250514"), apiKey: apiKey.trim() };
}

async function fetchWithTimeout(url: string, options: RequestInit, timeout = 900_000, externalSignal?: AbortSignal) {
  const controller = new AbortController();
  const onAbort = () => controller.abort(externalSignal?.reason);
  if (externalSignal?.aborted) onAbort();
  else externalSignal?.addEventListener("abort", onAbort, { once: true });
  const timer = setTimeout(() => controller.abort(new Error("AI_PROVIDER_TIMEOUT")), timeout);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener("abort", onAbort);
  }
}

export function stripJsonFence(value: string) {
  return value.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
}

function likelyEnglish(value: string) {
  const text = value.toLowerCase();
  const en = (text.match(/\b(the|and|with|chapter|story|writer|rewrite|replace|summary|character|scene|this|that|your|should|based|existing|creating)\b/g) ?? []).length;
  const vi = (text.match(/\b(và|của|cho|với|chương|truyện|nhân vật|cảnh|viết|sửa|đoạn|tác giả|không|được|đang|đã|một|những|này)\b/g) ?? []).length;
  const diacritics = (value.match(/[ăâđêôơưáàảãạấầẩẫậắằẳẵặéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]/giu) ?? []).length;
  return en >= 4 && en > vi * 1.5 && diacritics < 4;
}

function usageFromPayload(cfg: ProviderCfg, payload: any): ProviderUsage {
  let input: number | null = null;
  let output: number | null = null;
  let total: number | null = null;
  let load: number | null = null;
  if (cfg.provider === "ollama") {
    input = Number.isFinite(Number(payload?.prompt_eval_count)) ? Number(payload.prompt_eval_count) : null;
    output = Number.isFinite(Number(payload?.eval_count)) ? Number(payload.eval_count) : null;
    total = Number.isFinite(Number(payload?.total_duration)) ? Number(payload.total_duration) / 1e6 : null;
    load = Number.isFinite(Number(payload?.load_duration)) ? Number(payload.load_duration) / 1e6 : null;
  } else if (cfg.provider === "openai") {
    input = Number.isFinite(Number(payload?.usage?.input_tokens)) ? Number(payload.usage.input_tokens) : null;
    output = Number.isFinite(Number(payload?.usage?.output_tokens)) ? Number(payload.usage.output_tokens) : null;
  } else {
    input = Number.isFinite(Number(payload?.usage?.input_tokens)) ? Number(payload.usage.input_tokens) : null;
    output = Number.isFinite(Number(payload?.usage?.output_tokens)) ? Number(payload.usage.output_tokens) : null;
  }
  const used = input == null && output == null ? null : (input ?? 0) + (output ?? 0);
  const window = cfg.numCtx && cfg.numCtx > 0 ? cfg.numCtx : null;
  return {
    provider: cfg.provider,
    model: cfg.model,
    inputTokens: input,
    outputTokens: output,
    contextUsedTokens: used,
    contextWindowTokens: window,
    contextPercent: used != null && window ? Math.round((used / window) * 1000) / 10 : null,
    totalDurationMs: total,
    loadDurationMs: load,
  };
}

export async function providerText(cfg: ProviderCfg, messages: Array<{ role: string; content: string }>, signal?: AbortSignal) {
  if (cfg.provider === "ollama") {
    const response = await fetchWithTimeout(`${cfg.baseUrl.replace(/\/+$/, "")}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: cfg.model, messages, stream: false, options: { num_ctx: Number(cfg.numCtx ?? 8192) } }),
    }, 900_000, signal);
    const raw = await response.text();
    if (!response.ok) throw new Error(`Ollama HTTP ${response.status}: ${raw.slice(0, 800)}`);
    const payload = JSON.parse(raw);
    return { content: String(payload?.message?.content ?? "").trim(), usage: usageFromPayload(cfg, payload) };
  }
  if (!cfg.apiKey) throw new Error(`${providerLabel(cfg.provider)} chưa có API key trong Cài đặt.`);
  const system = messages.filter((row) => row.role === "system").map((row) => row.content).join("\n\n");
  const conversational = messages.filter((row) => row.role !== "system").map((row) => ({ role: row.role === "assistant" ? "assistant" : "user", content: row.content }));

  if (cfg.provider === "openai") {
    const response = await fetchWithTimeout(`${cfg.baseUrl.replace(/\/+$/, "")}/responses`, {
      method: "POST",
      headers: { authorization: `Bearer ${cfg.apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ model: cfg.model, ...(system ? { instructions: system } : {}), input: conversational, max_output_tokens: 8192 }),
    }, 900_000, signal);
    const raw = await response.text();
    if (!response.ok) throw new Error(`OpenAI HTTP ${response.status}: ${raw.slice(0, 900)}`);
    const payload = JSON.parse(raw);
    const content = payload.output_text ? String(payload.output_text).trim() : (payload.output ?? []).flatMap((item: any) => item.content ?? []).filter((item: any) => item.type === "output_text").map((item: any) => String(item.text ?? "")).join("\n").trim();
    return { content, usage: usageFromPayload(cfg, payload) };
  }

  const response = await fetchWithTimeout(`${cfg.baseUrl.replace(/\/+$/, "")}/messages`, {
    method: "POST",
    headers: { "x-api-key": cfg.apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: cfg.model, max_tokens: 8192, ...(system ? { system } : {}), messages: conversational }),
  }, 900_000, signal);
  const raw = await response.text();
  if (!response.ok) throw new Error(`Anthropic HTTP ${response.status}: ${raw.slice(0, 900)}`);
  const payload = JSON.parse(raw);
  const content = (payload?.content ?? []).filter((item: any) => item.type === "text").map((item: any) => String(item.text ?? "")).join("\n").trim();
  return { content, usage: usageFromPayload(cfg, payload) };
}

export async function providerVietnameseText(cfg: ProviderCfg, messages: Array<{ role: string; content: string }>, signal?: AbortSignal) {
  const contract = "BẮT BUỘC: mọi nội dung ngôn ngữ tự nhiên phải viết bằng tiếng Việt có dấu. Không trả tiêu đề, tóm tắt, POV, giải thích hay prose bằng tiếng Anh. Giữ nguyên key JSON kỹ thuật nếu schema yêu cầu.";
  const first = await providerText(cfg, [{ role: "system", content: contract }, ...messages], signal);
  if (!likelyEnglish(first.content)) return first;
  const repaired = await providerText(cfg, [
    { role: "system", content: `${contract} Bạn đang sửa lỗi ngôn ngữ. Giữ nguyên dữ kiện, cấu trúc JSON/Markdown và ý nghĩa; chỉ chuyển phần ngôn ngữ tự nhiên sang tiếng Việt có dấu.` },
    { role: "user", content: first.content },
  ], signal);
  if (likelyEnglish(repaired.content)) throw new Error("AI vẫn trả nội dung chủ yếu bằng tiếng Anh sau lượt sửa ngôn ngữ.");
  repaired.usage.languageRepaired = true;
  return repaired;
}
