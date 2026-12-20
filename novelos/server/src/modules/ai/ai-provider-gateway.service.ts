import { Injectable } from '@nestjs/common';
import { lookup } from 'node:dns/promises';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { normalizeAiCompatibleEndpoint } from '@server/root/modules/ai/ai-execution-policy';
import type { ExecuteAiDto } from '@server/root/modules/ai/dto/execute-ai.dto';

export type AiProviderRequest = {
  apiKey: string;
  context?: string;
  history?: string;
  endpoint?: string;
  message: string;
  model: string;
  provider: ExecuteAiDto['provider'];
  maxOutputTokens: number;
};

export type AiProviderResult = {
  content: string;
  inputTokens?: number;
  outputTokens?: number;
};

@Injectable()
export class AiProviderGatewayService {
  constructor(private readonly config: AppConfigService) {}

  async call(input: AiProviderRequest): Promise<AiProviderResult> {
    const endpoint = providerEndpoint(
      input.provider,
      input.endpoint,
      this.config.aiCompatibleAllowedHosts,
    );
    const pinnedAddress =
      input.provider === 'openai_compatible'
        ? await resolvePublicProviderIpv4(endpoint)
        : undefined;
    const promptParts: string[] = [];
    if (input.context?.trim()) {
      promptParts.push(`Source context:\n${input.context.trim()}`);
    }
    if (input.history?.trim()) {
      promptParts.push(`Conversation history:\n${input.history.trim()}`);
    }
    promptParts.push(`Author request:\n${input.message.trim()}`);
    const prompt = promptParts.join('\n\n');
    const headers: Record<string, string> = {
      'content-type': 'application/json',
    };
    const body = {
      model: input.model,
      max_tokens: input.maxOutputTokens,
      messages: [{ role: 'user', content: prompt }],
    };
    if (input.provider === 'anthropic') {
      headers['x-api-key'] = input.apiKey;
      headers['anthropic-version'] = '2023-06-01';
    } else {
      headers.authorization = `Bearer ${input.apiKey}`;
    }
    const response = pinnedAddress
      ? await requestPinnedHttpsJson(
          endpoint,
          headers,
          JSON.stringify(body),
          pinnedAddress,
        )
      : await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(120_000),
          redirect: 'error',
        }).then(async (next) => ({
          ok: next.ok,
          status: next.status,
          payload: (await next.json().catch(() => null)) as Record<
            string,
            unknown
          > | null,
        }));
    const payload = response.payload;
    if (!response.ok) throw new Error('AI_PROVIDER_HTTP_ERROR');
    const content = extractProviderContent(input.provider, payload);
    if (!content) throw new Error('AI_PROVIDER_EMPTY_RESPONSE');
    const usage = payload?.usage as
      | {
          input_tokens?: number;
          output_tokens?: number;
          prompt_tokens?: number;
          completion_tokens?: number;
        }
      | undefined;
    return {
      content,
      inputTokens: usage?.input_tokens ?? usage?.prompt_tokens,
      outputTokens: usage?.output_tokens ?? usage?.completion_tokens,
    };
  }
}

function providerEndpoint(
  provider: ExecuteAiDto['provider'],
  customEndpoint?: string,
  allowedHosts: ReadonlyArray<string> = [],
) {
  if (provider === 'openai') {
    return 'https://api.openai.com/v1/chat/completions';
  }
  if (provider === 'anthropic') return 'https://api.anthropic.com/v1/messages';
  if (!customEndpoint) throw new Error('AI_ENDPOINT_REQUIRED');
  return normalizeAiCompatibleEndpoint(customEndpoint, new Set(allowedHosts));
}

function isPublicIpv4Address(hostname: string) {
  if (!/^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) return false;
  const octets = hostname.split('.').map(Number);
  if (octets.some((entry) => entry < 0 || entry > 255)) return false;
  const [first, second] = octets;
  if (first === 0 || first === 10 || first === 127 || first >= 224) {
    return false;
  }
  if (first === 100 && second >= 64 && second <= 127) return false;
  if (first === 169 && second === 254) return false;
  if (first === 172 && second >= 16 && second <= 31) return false;
  if (first === 192 && second === 0) return false;
  if (first === 192 && second === 168) return false;
  if (first === 198 && (second === 18 || second === 19 || second === 51)) {
    return false;
  }
  if (first === 203 && second === 0 && octets[2] === 113) return false;
  return true;
}

async function resolvePublicProviderIpv4(endpoint: string): Promise<string> {
  try {
    const hostname = new URL(endpoint).hostname;
    const addresses = isIP(hostname)
      ? [hostname]
      : (await lookup(hostname, { all: true, verbatim: true })).map(
          (entry) => entry.address,
        );
    if (
      addresses.length === 0 ||
      addresses.some(
        (address) => isIP(address) !== 4 || !isPublicIpv4Address(address),
      )
    ) {
      throw new Error('AI_ENDPOINT_NOT_ALLOWED');
    }
    return addresses[0];
  } catch {
    throw new Error('AI_ENDPOINT_NOT_ALLOWED');
  }
}

function requestPinnedHttpsJson(
  endpoint: string,
  headers: Record<string, string>,
  body: string,
  address: string,
): Promise<{
  ok: boolean;
  status: number;
  payload: Record<string, unknown> | null;
}> {
  return new Promise((resolve, reject) => {
    const url = new URL(endpoint);
    const request = httpsRequest(
      {
        hostname: address,
        port: 443,
        path: `${url.pathname}${url.search}`,
        method: 'POST',
        headers: { ...headers, host: url.hostname },
        servername: url.hostname,
        lookup: (_hostname, _options, callback) => callback(null, address, 4),
        timeout: 120_000,
      },
      (response) => {
        let raw = '';
        let size = 0;
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => {
          size += Buffer.byteLength(chunk, 'utf8');
          if (size > 8 * 1024 * 1024) {
            request.destroy(new Error('AI_PROVIDER_RESPONSE_TOO_LARGE'));
            return;
          }
          raw += chunk;
        });
        response.on('end', () => {
          let payload: Record<string, unknown> | null = null;
          try {
            payload = JSON.parse(raw || 'null') as Record<
              string,
              unknown
            > | null;
          } catch {
            payload = null;
          }
          const status = response.statusCode ?? 500;
          resolve({ ok: status >= 200 && status < 300, status, payload });
        });
      },
    );
    request.on('timeout', () =>
      request.destroy(new Error('AI_PROVIDER_TIMEOUT')),
    );
    request.on('error', reject);
    request.end(body);
  });
}

function extractProviderContent(
  provider: ExecuteAiDto['provider'],
  payload: Record<string, unknown> | null,
) {
  if (provider === 'anthropic') {
    const content = payload?.content;
    if (!Array.isArray(content)) return '';
    return content
      .filter((item): item is { type?: string; text?: string } =>
        Boolean(item && typeof item === 'object'),
      )
      .filter((item) => item.type === 'text' && typeof item.text === 'string')
      .map((item) => item.text)
      .join('\n');
  }
  const choices = payload?.choices;
  if (!Array.isArray(choices)) return '';
  const first = choices[0] as { message?: { content?: unknown } } | undefined;
  return typeof first?.message?.content === 'string'
    ? first.message.content
    : '';
}
