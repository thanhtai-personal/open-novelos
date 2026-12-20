import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

// Text mirror of structuredContent for MCP clients that only read `content`
// (MCP 2025-06-18: tools returning structuredContent SHOULD also return the
// serialized JSON in a TextContent block).

export const AUTHOR_MCP_TEXT_JSON_LIMIT = 100_000;

// Entries at or below this serialized size are always kept verbatim, so ids,
// versionId, revision, cursors and pagination objects survive truncation.
const SMALL_ENTRY_CHARS = 2_000;
const TRUNCATION_OVERHEAD_CHARS = 2_000;
const CONTINUATION_KEY =
  /^(next_?cursor|cursor|next_?offset|offset|next_?page|page|page_?size|limit|has_?more|total(_?count)?|pagination)$/iu;

type TextBlock = { type: 'text'; text: string };

type TruncatedField = {
  path: string;
  originalChars?: number;
  includedChars?: number;
  originalItems?: number;
  includedItems?: number;
};

export function structuredContentText(
  structuredContent: Record<string, unknown>,
  limit = AUTHOR_MCP_TEXT_JSON_LIMIT,
): TextBlock {
  const full = JSON.stringify(structuredContent);
  if (full.length <= limit) return { type: 'text', text: full };

  const fields: TruncatedField[] = [];
  const truncated = truncateValue(
    structuredContent,
    Math.max(limit - TRUNCATION_OVERHEAD_CHARS, 0),
    '',
    fields,
  ) as Record<string, unknown>;
  const continuation = collectContinuation(structuredContent);
  const notice =
    `Payload truncated: ${full.length} characters exceed the ${limit}-character text limit. ` +
    'Identifier and pagination fields are kept in full; listed fields were shortened. ' +
    (Object.keys(continuation).length > 0
      ? 'Use the continuation cursor/offset values with the same tool to read further, or read structuredContent for the complete result.'
      : 'Read structuredContent for the complete result, or narrow the request.');

  return {
    type: 'text',
    text: JSON.stringify({
      ...truncated,
      _truncation: {
        truncated: true,
        originalChars: full.length,
        limit,
        notice,
        fields,
        ...(Object.keys(continuation).length > 0 ? { continuation } : {}),
      },
    }),
  };
}

export function withStructuredContentText<
  T extends {
    content: TextBlock[];
    structuredContent: Record<string, unknown>;
  },
>(result: T): T {
  return {
    ...result,
    content: [
      ...result.content,
      structuredContentText(result.structuredContent),
    ],
  };
}

function size(value: unknown): number {
  return JSON.stringify(value)?.length ?? 0;
}

function truncateValue(
  value: unknown,
  budget: number,
  path: string,
  fields: TruncatedField[],
): unknown {
  const original = size(value);
  if (original <= budget) return value;

  if (typeof value === 'string') {
    let included = value.slice(0, Math.max(budget - 2, 0));
    // Escaped characters (quotes, newlines) make the JSON form longer.
    while (included.length > 0 && size(included) > budget) {
      included = included.slice(
        0,
        Math.floor((included.length * budget) / size(included)) - 1,
      );
    }
    fields.push({
      path: path || '$',
      originalChars: value.length,
      includedChars: included.length,
    });
    return included;
  }

  if (Array.isArray(value)) {
    const items: unknown[] = [];
    let used = 2;
    for (const item of value) {
      const itemSize = size(item) + 1;
      if (used + itemSize > budget) break;
      items.push(item);
      used += itemSize;
    }
    fields.push({
      path: path || '$',
      originalItems: value.length,
      includedItems: items.length,
    });
    return items;
  }

  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    const output: Record<string, unknown> = {};
    let remaining = budget - 2;
    const large: [string, unknown][] = [];
    for (const [key, entry] of entries) {
      const entrySize = size(entry);
      if (entrySize <= SMALL_ENTRY_CHARS) {
        output[key] = entry;
        remaining -= entrySize + key.length + 4;
      } else {
        large.push([key, entry]);
      }
    }
    large.forEach(([key, entry], index) => {
      const share = Math.max(
        Math.floor(remaining / (large.length - index)) - key.length - 4,
        0,
      );
      const next = truncateValue(
        entry,
        share,
        path ? `${path}.${key}` : key,
        fields,
      );
      output[key] = next;
      remaining -= size(next) + key.length + 4;
    });
    // Keep the original key order.
    return Object.fromEntries(entries.map(([key]) => [key, output[key]]));
  }

  return value;
}

function collectContinuation(
  value: unknown,
  path = '',
  depth = 0,
  found: Record<string, unknown> = {},
): Record<string, unknown> {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    depth > 3
  ) {
    return found;
  }
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const entryPath = path ? `${path}.${key}` : key;
    if (CONTINUATION_KEY.test(key) && size(entry) <= SMALL_ENTRY_CHARS) {
      found[entryPath] = entry;
    } else {
      collectContinuation(entry, entryPath, depth + 1, found);
    }
  }
  return found;
}

// `?text=summary` connections read results from structuredContent only, so the
// JSON mirror in content is dropped instead of sending every result twice.
// The default keeps the mirror for clients that only read content.
export type AuthorMcpTextMode = 'json' | 'summary';

export function parseAuthorMcpTextMode(value: unknown): AuthorMcpTextMode {
  return value === 'summary' ? 'summary' : 'json';
}

const STRUCTURED_ONLY_NOTE = 'NovelOS result is in structuredContent.';

export function withoutStructuredContentMirror<T>(result: T): T {
  const value = result as {
    content?: TextBlock[];
    structuredContent?: Record<string, unknown>;
    isError?: boolean;
  };
  if (
    !value ||
    value.isError ||
    !value.structuredContent ||
    !Array.isArray(value.content)
  )
    return result;
  const mirror = structuredContentText(value.structuredContent).text;
  const content = value.content.filter(
    (block) => !(block.type === 'text' && block.text === mirror),
  );
  if (content.length === value.content.length) return result;
  return {
    ...value,
    content: content.length
      ? content
      : [{ type: 'text', text: STRUCTURED_ONLY_NOTE }],
  } as T;
}

export function withAuthorMcpTextMode(
  server: McpServer,
  mode: AuthorMcpTextMode,
): McpServer {
  if (mode === 'json') return server;
  const register = server.registerTool.bind(server);
  server.registerTool = ((
    name: string,
    config: unknown,
    callback: (...args: unknown[]) => unknown,
  ) =>
    register(
      name,
      config as never,
      (async (...args: unknown[]) =>
        withoutStructuredContentMirror(await callback(...args))) as never,
    )) as typeof server.registerTool;
  return server;
}
