import { loadConfig } from '@novelos/root/engine/lib/core.mjs';

export const NOVEL_OS_LOCAL_MODEL_POOL = Object.freeze({
  highIq: 'hf.co/mradermacher/Qwen3.5-9B-Claude-4.6-HighIQ-INSTRUCT-HERETIC-UNCENSORED-GGUF:Q4_K_M',
  writer: 'hf.co/mradermacher/EVA-Qwen2.5-14B-v0.2-GGUF:Q4_K_M',
  inkos: 'qwen3.5-inkos:9b',
});

export const AI_TASK_ROUTE_DEFAULTS = Object.freeze({
  outline: { provider: 'ollama', model: NOVEL_OS_LOCAL_MODEL_POOL.highIq, numCtx: 16384, temperature: 0.35 },
  arc: { provider: 'ollama', model: NOVEL_OS_LOCAL_MODEL_POOL.highIq, numCtx: 16384, temperature: 0.4 },
  chapterList: { provider: 'ollama', model: NOVEL_OS_LOCAL_MODEL_POOL.highIq, numCtx: 16384, temperature: 0.35 },
  chapterSeed: { provider: 'ollama', model: NOVEL_OS_LOCAL_MODEL_POOL.highIq, numCtx: 8192, temperature: 0.35 },
  scenePlan: { provider: 'ollama', model: NOVEL_OS_LOCAL_MODEL_POOL.highIq, numCtx: 8192, temperature: 0.3 },
  writer: { provider: 'ollama', model: NOVEL_OS_LOCAL_MODEL_POOL.writer, numCtx: 16384, temperature: 0.75 },
  critic: { provider: 'ollama', model: NOVEL_OS_LOCAL_MODEL_POOL.highIq, numCtx: 12288, temperature: 0.2 },
  revise: { provider: 'ollama', model: NOVEL_OS_LOCAL_MODEL_POOL.writer, numCtx: 16384, temperature: 0.6 },
  continuity: { provider: 'ollama', model: NOVEL_OS_LOCAL_MODEL_POOL.inkos, numCtx: 8192, temperature: 0.15 },
  characterState: { provider: 'ollama', model: NOVEL_OS_LOCAL_MODEL_POOL.highIq, numCtx: 12288, temperature: 0.2 },
  timelineSync: { provider: 'ollama', model: NOVEL_OS_LOCAL_MODEL_POOL.highIq, numCtx: 12288, temperature: 0.2 },
});

const PROVIDER_DEFAULTS = {
  ollama: {
    baseUrl: 'http://127.0.0.1:11434',
    model: NOVEL_OS_LOCAL_MODEL_POOL.highIq,
    temperature: 0.45,
    numCtx: 8192,
    timeoutMs: 900000,
    autoCritique: true,
    maxRevisionPasses: 1
  },
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-5.6',
    timeoutMs: 900000,
    autoCritique: true,
    maxRevisionPasses: 1
  },
  anthropic: {
    baseUrl: 'https://api.anthropic.com/v1',
    model: 'claude-sonnet-4-20250514',
    timeoutMs: 900000,
    maxTokens: 8192,
    autoCritique: true,
    maxRevisionPasses: 1
  }
};

function normalizeBaseUrl(value) {
  return String(value || '').replace(/\/+$/, '');
}


const VIETNAMESE_OUTPUT_CONTRACT = `NGÔN NGỮ ĐẦU RA BẮT BUỘC: tiếng Việt tự nhiên, có dấu. Không dùng tiếng Anh cho tiêu đề, POV, tóm tắt, diễn biến, nhận xét hoặc prose; chỉ giữ nguyên tên riêng, model, code, khóa JSON và thuật ngữ kỹ thuật không nên dịch.`;

const ENGLISH_MARKERS = new Set('the a an and or but with without from into for to of is are was were be been being this that these those chapter title summary creating based existing new following structure initial character relationships scene goal avoid constraints ending story runtime card generation'.split(/\s+/));
const VIETNAMESE_MARKERS = new Set('và hoặc nhưng với không từ trong cho của là được này đó những chương tiêu đề tóm tắt diễn biến dựa theo hiện có nhân vật cảnh mục tiêu tránh ràng buộc kết thúc truyện'.split(/\s+/));

function languageTokens(value) {
  return String(value ?? '').toLowerCase().normalize('NFKC').match(/[\p{L}]+/gu) ?? [];
}

export function likelyEnglishOutput(value) {
  const tokens = languageTokens(value);
  if (tokens.length < 8) return false;
  let en = 0; let vi = 0; let vietnameseDiacritics = 0;
  for (const token of tokens) {
    if (ENGLISH_MARKERS.has(token)) en += 1;
    if (VIETNAMESE_MARKERS.has(token)) vi += 1;
    if (/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(token)) vietnameseDiacritics += 1;
  }
  return en >= 4 && en > vi * 1.5 && vietnameseDiacritics < Math.max(2, Math.floor(tokens.length * 0.08));
}

function structuredLanguageText(value) {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(structuredLanguageText).join('\n');
  if (value && typeof value === 'object') return Object.values(value).map(structuredLanguageText).join('\n');
  return '';
}

function durationMs(value) {
  const number = Number(value ?? 0);
  return Number.isFinite(number) && number > 0 ? Math.round(number / 1_000_000) : null;
}

export function usageFromPayload(payload, cfg = {}) {
  const inputTokens = Number(payload?.prompt_eval_count ?? payload?.usage?.input_tokens ?? payload?.usage?.prompt_tokens ?? 0) || null;
  const outputTokens = Number(payload?.eval_count ?? payload?.usage?.output_tokens ?? payload?.usage?.completion_tokens ?? 0) || null;
  const contextUsedTokens = inputTokens == null && outputTokens == null ? null : Number(inputTokens ?? 0) + Number(outputTokens ?? 0);
  const contextWindowTokens = Number(cfg?.numCtx ?? 0) || null;
  return {
    provider: String(cfg?.provider ?? 'ollama'),
    model: String(cfg?.model ?? payload?.model ?? ''),
    inputTokens,
    outputTokens,
    contextUsedTokens,
    contextWindowTokens,
    contextPercent: contextUsedTokens != null && contextWindowTokens ? Number(((contextUsedTokens / contextWindowTokens) * 100).toFixed(1)) : null,
    totalDurationMs: durationMs(payload?.total_duration),
    loadDurationMs: durationMs(payload?.load_duration),
  };
}

function withVietnameseContract(messages) {
  const rows = [...(messages ?? [])];
  const systemIndex = rows.findIndex((row) => ['system', 'developer'].includes(String(row?.role ?? '')));
  if (systemIndex >= 0) rows[systemIndex] = { ...rows[systemIndex], content: `${rows[systemIndex].content}\n\n${VIETNAMESE_OUTPUT_CONTRACT}` };
  else rows.unshift({ role: 'system', content: VIETNAMESE_OUTPUT_CONTRACT });
  return rows;
}

function networkCause(error) {
  const cause = error?.cause && typeof error.cause === 'object' ? error.cause : null;
  return {
    code: String(cause?.code ?? error?.code ?? 'OLLAMA_FETCH_FAILED'),
    message: String(cause?.message ?? error?.message ?? 'fetch failed'),
    address: cause?.address ? String(cause.address) : null,
    port: Number.isFinite(Number(cause?.port)) ? Number(cause.port) : null,
  };
}

function ollamaNetworkError(cfg, error) {
  const cause = networkCause(error);
  const target = cause.address && cause.port ? `${cause.address}:${cause.port}` : normalizeBaseUrl(cfg.baseUrl);
  const wrapped = new Error(`Mất kết nối Ollama (${cause.code}) tại ${target}: ${cause.message}`);
  wrapped.code = cause.code;
  wrapped.details = {
    provider: 'ollama',
    endpoint: `${normalizeBaseUrl(cfg.baseUrl)}/api/chat`,
    model: cfg.model,
    numCtx: Number(cfg.numCtx ?? 0) || null,
    cause,
    retryable: ['ECONNREFUSED', 'ECONNRESET', 'UND_ERR_SOCKET', 'ETIMEDOUT', 'OLLAMA_FETCH_FAILED'].includes(cause.code),
  };
  return wrapped;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Number(timeoutMs ?? 900000));
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export function resolveAiConfig(config, overrides = {}) {
  const provider = String(overrides.provider ?? config?.ai?.defaultProvider ?? 'ollama');
  if (!Object.hasOwn(PROVIDER_DEFAULTS, provider)) throw new Error(`AI provider không hỗ trợ: ${provider}`);
  const providerConfig = config?.ai?.providers?.[provider] ?? {};
  return {
    provider,
    ...PROVIDER_DEFAULTS[provider],
    ...providerConfig,
    ...overrides,
    apiKey: provider === 'ollama' ? '' : String(overrides.apiKey ?? '').trim()
  };
}

export function resolveAiTaskConfig(config, task, overrides = {}) {
  const defaults = AI_TASK_ROUTE_DEFAULTS[task];
  if (!defaults) throw new Error(`AI task routing không hỗ trợ: ${task}`);
  const configured = config?.ai?.routing?.[task] ?? {};
  return resolveAiConfig(config, {
    ...defaults,
    ...configured,
    ...overrides,
  });
}

function messageGroups(messages) {
  const system = [];
  const conversational = [];
  for (const message of messages ?? []) {
    const role = String(message?.role ?? 'user');
    const content = String(message?.content ?? '');
    if (!content) continue;
    if (role === 'system' || role === 'developer') system.push(content);
    else conversational.push({ role: role === 'assistant' ? 'assistant' : 'user', content });
  }
  return { system: system.join('\n\n'), conversational };
}

function outputTextFromOpenAi(payload) {
  if (typeof payload?.output_text === 'string' && payload.output_text.trim()) return payload.output_text.trim();
  const parts = [];
  for (const item of payload?.output ?? []) {
    for (const content of item?.content ?? []) {
      if (content?.type === 'output_text' && content.text) parts.push(String(content.text));
    }
  }
  return parts.join('\n').trim();
}

function outputTextFromAnthropic(payload) {
  return (payload?.content ?? [])
    .filter((item) => item?.type === 'text' && item.text)
    .map((item) => String(item.text))
    .join('\n')
    .trim();
}

export async function aiChat({ cfg, messages, format = null, temperature = null, maxTokens = null }) {
  const provider = cfg.provider ?? 'ollama';
  if (provider === 'ollama') {
    let response;
    try {
      response = await fetchWithTimeout(`${normalizeBaseUrl(cfg.baseUrl)}/api/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model: cfg.model,
          messages,
          stream: false,
          ...(format ? { format } : {}),
          options: {
            temperature: temperature ?? cfg.temperature,
            num_ctx: Number(cfg.numCtx ?? 8192)
          }
        })
      }, cfg.timeoutMs);
    } catch (error) {
      if (error?.name === 'AbortError') {
        const wrapped = new Error(`Ollama timeout sau ${cfg.timeoutMs}ms · model ${cfg.model} · context ${cfg.numCtx ?? 8192}.`);
        wrapped.code = 'OLLAMA_TIMEOUT';
        wrapped.details = { provider: 'ollama', model: cfg.model, numCtx: Number(cfg.numCtx ?? 8192), timeoutMs: Number(cfg.timeoutMs) };
        throw wrapped;
      }
      throw ollamaNetworkError(cfg, error);
    }
    const raw = await response.text();
    if (!response.ok) {
      const error = new Error(`Ollama HTTP ${response.status}: ${raw.slice(0, 1000)}`);
      error.code = `OLLAMA_HTTP_${response.status}`;
      error.details = { provider: 'ollama', model: cfg.model, numCtx: Number(cfg.numCtx ?? 8192), status: response.status };
      throw error;
    }
    let payload;
    try { payload = JSON.parse(raw); }
    catch (error) {
      const wrapped = new Error(`Ollama trả dữ liệu không phải JSON: ${error.message}`);
      wrapped.code = 'OLLAMA_INVALID_JSON';
      wrapped.details = { model: cfg.model, preview: raw.slice(0, 500) };
      throw wrapped;
    }
    const content = String(payload?.message?.content ?? '').trim();
    if (!content) throw new Error('Ollama không trả nội dung.');
    return { content, payload, usage: usageFromPayload(payload, cfg) };
  }

  if (!cfg.apiKey) throw new Error(`${provider === 'openai' ? 'OpenAI' : 'Claude'} chưa có API key trong Cài đặt NovelOS.`);
  const grouped = messageGroups(messages);

  if (provider === 'openai') {
    const response = await fetchWithTimeout(`${normalizeBaseUrl(cfg.baseUrl)}/responses`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${cfg.apiKey}`,
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        model: cfg.model,
        ...(grouped.system ? { instructions: grouped.system } : {}),
        input: grouped.conversational,
        max_output_tokens: Number(maxTokens ?? cfg.maxTokens ?? 8192)
      })
    }, cfg.timeoutMs);
    const raw = await response.text();
    if (!response.ok) throw new Error(`OpenAI HTTP ${response.status}: ${raw.slice(0, 1200)}`);
    const payload = JSON.parse(raw);
    const content = outputTextFromOpenAi(payload);
    if (!content) throw new Error('OpenAI không trả nội dung văn bản.');
    return { content, payload, usage: usageFromPayload(payload, cfg) };
  }

  const response = await fetchWithTimeout(`${normalizeBaseUrl(cfg.baseUrl)}/messages`, {
    method: 'POST',
    headers: {
      'x-api-key': cfg.apiKey,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      model: cfg.model,
      max_tokens: Number(maxTokens ?? cfg.maxTokens ?? 8192),
      ...(grouped.system ? { system: grouped.system } : {}),
      messages: grouped.conversational,
      ...(temperature == null ? {} : { temperature })
    })
  }, cfg.timeoutMs);
  const raw = await response.text();
  if (!response.ok) throw new Error(`Anthropic HTTP ${response.status}: ${raw.slice(0, 1200)}`);
  const payload = JSON.parse(raw);
  const content = outputTextFromAnthropic(payload);
  if (!content) throw new Error('Claude không trả nội dung văn bản.');
  return { content, payload, usage: usageFromPayload(payload, cfg) };
}

function parseJsonContent(content) {
  let text = String(content ?? '').trim();
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  return JSON.parse(text);
}

export async function aiVietnameseChat({ cfg, messages, format = null, temperature = null, maxTokens = null }) {
  const first = await aiChat({ cfg, messages: withVietnameseContract(messages), format, temperature, maxTokens });
  if (!likelyEnglishOutput(first.content)) return { ...first, usages: [first.usage].filter(Boolean), languageRepaired: false };
  const repair = await aiChat({
    cfg,
    format,
    temperature: Math.min(Number(temperature ?? cfg.temperature ?? 0.2), 0.2),
    maxTokens,
    messages: [
      { role: 'system', content: `${VIETNAMESE_OUTPUT_CONTRACT}\nBạn đang sửa lỗi ngôn ngữ. Giữ nguyên sự kiện, dữ kiện, tên riêng, Markdown và cấu trúc; chỉ chuyển phần diễn đạt tiếng Anh sang tiếng Việt tự nhiên.` },
      { role: 'user', content: `Đầu ra trước bị sai ngôn ngữ. Hãy trả lại nội dung đã sửa, không giải thích thêm:\n\n${first.content}` },
    ],
  });
  if (likelyEnglishOutput(repair.content)) {
    const error = new Error('AI vẫn trả nội dung chủ yếu bằng tiếng Anh sau lượt sửa ngôn ngữ. NovelOS không lưu artifact này.');
    error.code = 'AI_LANGUAGE_MISMATCH';
    error.details = { provider: cfg.provider, model: cfg.model, language: 'vi', preview: repair.content.slice(0, 500) };
    throw error;
  }
  return { ...repair, usages: [first.usage, repair.usage].filter(Boolean), languageRepaired: true };
}

export async function aiStructured({ cfg, messages, schema, temperature = 0.25, language = 'vi' }) {
  const preparedMessages = language === 'vi' ? withVietnameseContract(messages) : messages;
  const callStructured = async (rows, temp = temperature) => {
    if (cfg.provider === 'ollama') return aiChat({ cfg, messages: rows, format: schema, temperature: temp });
    const schemaPrompt = {
      role: 'user',
      content: `Chỉ trả về duy nhất một JSON object hợp lệ, không Markdown, đúng JSON Schema sau:\n${JSON.stringify(schema)}`
    };
    return aiChat({ cfg, messages: [...rows, schemaPrompt], temperature: temp });
  };

  const first = await callStructured(preparedMessages);
  let firstValue;
  try { firstValue = parseJsonContent(first.content); }
  catch (error) { throw new Error(`${cfg.provider === 'ollama' ? 'Ollama' : cfg.provider} structured output không parse được JSON: ${error.message}`); }
  const firstLanguage = structuredLanguageText(firstValue);
  if (language !== 'vi' || !likelyEnglishOutput(firstLanguage)) return { value: firstValue, payload: first.payload, usage: first.usage, usages: [first.usage].filter(Boolean), languageRepaired: false };

  const repair = await callStructured([
    { role: 'system', content: `${VIETNAMESE_OUTPUT_CONTRACT}\nSửa JSON dưới đây: giữ NGUYÊN keys/schema/sự kiện/tên riêng, chỉ viết lại mọi giá trị ngôn ngữ tự nhiên sang tiếng Việt. Chỉ trả JSON.` },
    { role: 'user', content: JSON.stringify(firstValue) },
  ], 0.1);
  let repairedValue;
  try { repairedValue = parseJsonContent(repair.content); }
  catch (error) { throw new Error(`AI sửa ngôn ngữ nhưng JSON không hợp lệ: ${error.message}`); }
  if (likelyEnglishOutput(structuredLanguageText(repairedValue))) {
    const error = new Error('AI structured output vẫn chủ yếu bằng tiếng Anh sau lượt sửa. NovelOS không lưu artifact này.');
    error.code = 'AI_LANGUAGE_MISMATCH';
    error.details = { provider: cfg.provider, model: cfg.model, language: 'vi', preview: JSON.stringify(repairedValue).slice(0, 600) };
    throw error;
  }
  return { value: repairedValue, payload: repair.payload, usage: repair.usage, usages: [first.usage, repair.usage].filter(Boolean), languageRepaired: true };
}

export async function aiStatus({ provider: providerOverride = null, probe = false, apiKey = '', model = null, baseUrl = null, numCtx = null } = {}) {
  const config = await loadConfig();
  const cfg = resolveAiConfig(config, {
    ...(providerOverride ? { provider: providerOverride } : {}),
    ...(apiKey ? { apiKey } : {}),
    ...(model ? { model } : {}),
    ...(baseUrl ? { baseUrl } : {}),
    ...(numCtx ? { numCtx } : {}),
  });
  if (cfg.provider === 'ollama') {
    try {
      const started = Date.now();
      const response = await fetchWithTimeout(`${normalizeBaseUrl(cfg.baseUrl)}/api/tags`, { method: 'GET' }, 5000);
      const raw = await response.text();
      if (!response.ok) return { available: false, configured: true, provider: 'ollama', baseUrl: cfg.baseUrl, model: cfg.model, error: `HTTP ${response.status}: ${raw.slice(0, 300)}` };
      const payload = JSON.parse(raw);
      const models = (payload.models ?? []).map((row) => row.name).filter(Boolean);
      const exact = models.includes(cfg.model) || models.some((name) => name.split(':')[0] === cfg.model.split(':')[0]);
      return { available: true, configured: true, provider: 'ollama', baseUrl: cfg.baseUrl, model: cfg.model, modelInstalled: exact, models, latencyMs: Date.now() - started };
    } catch (error) {
      const cause = networkCause(error);
      return {
        available: false,
        configured: true,
        provider: 'ollama',
        baseUrl: cfg.baseUrl,
        model: cfg.model,
        modelInstalled: false,
        models: [],
        error: `${cause.code}: ${cause.message}`,
        details: { cause },
      };
    }
  }

  if (!cfg.apiKey) {
    return {
      available: false,
      configured: false,
      provider: cfg.provider,
      baseUrl: cfg.baseUrl,
      model: cfg.model,
      modelInstalled: false,
      models: [cfg.model],
      error: 'Chưa có API key.'
    };
  }
  if (!probe) {
    return { available: true, configured: true, provider: cfg.provider, baseUrl: cfg.baseUrl, model: cfg.model, modelInstalled: true, models: [cfg.model] };
  }
  const started = Date.now();
  try {
    await aiChat({
      cfg,
      maxTokens: 16,
      messages: [{ role: 'user', content: 'Chỉ trả lời đúng một từ: OK' }]
    });
    return { available: true, configured: true, provider: cfg.provider, baseUrl: cfg.baseUrl, model: cfg.model, modelInstalled: true, models: [cfg.model], latencyMs: Date.now() - started };
  } catch (error) {
    return { available: false, configured: true, provider: cfg.provider, baseUrl: cfg.baseUrl, model: cfg.model, modelInstalled: true, models: [cfg.model], latencyMs: Date.now() - started, error: error.message, details: error.details ?? null };
  }
}
