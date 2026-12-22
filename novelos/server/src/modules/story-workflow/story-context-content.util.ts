const STORY_CONTEXT_ACTION_TARGET_BYTES = 56_000;
const STORY_CONTEXT_ACTION_BUDGET_BYTES = 60_000;
const STORY_READ_ACTION_TARGET_BYTES = 24_000;
const STORY_READ_ACTION_BUDGET_BYTES = 28_000;
const STORY_READ_MIN_CHARS = 1200;

export function excerpt(value: string, max = 900): string {
  const normalized = value.replace(/\s+/g, ' ').trim();
  return normalized.length <= max
    ? normalized
    : `${normalized.slice(0, max - 1)}…`;
}

export function focusedMarkdownExcerpt(
  value: string,
  terms: Array<string | undefined>,
  max = 5000,
  fallback: 'head' | 'tail' = 'head',
): string {
  const content = value.trim();
  if (content.length <= max) return content;

  const needles = terms
    .flatMap((term) => {
      const normalized = term?.trim();
      if (!normalized) return [];
      return [
        normalized,
        ...normalized.split(/\s+/u).filter((token) => token.length >= 4),
      ];
    })
    .filter((term, index, all) => all.indexOf(term) === index);

  const lower = content.toLocaleLowerCase();
  let hit = -1;
  for (const needle of needles) {
    const index = lower.indexOf(needle.toLocaleLowerCase());
    if (index >= 0) {
      hit = index;
      break;
    }
  }

  let start: number;
  if (hit >= 0) {
    start = Math.max(0, hit - Math.floor(max * 0.3));
  } else if (fallback === 'tail') {
    start = Math.max(0, content.length - max);
  } else {
    start = 0;
  }

  start = Math.min(start, Math.max(0, content.length - max));
  const end = Math.min(content.length, start + max);
  const prefix = start > 0 ? '…\n' : '';
  const suffix = end < content.length ? '\n…' : '';
  return `${prefix}${content.slice(start, end).trim()}${suffix}`;
}

export function compactStoryData(value: unknown, max = 1800): unknown {
  const serialized = JSON.stringify(value);
  if (!serialized || serialized.length <= max) return value;
  return {
    truncated: true,
    excerpt: excerpt(serialized, max),
  };
}

export function boundedInt(
  raw: number | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (raw === undefined || !Number.isFinite(raw)) return fallback;
  return Math.min(Math.max(Math.trunc(raw), min), max);
}

export function chapterNumber(
  metadata: Record<string, unknown> | null,
): number {
  const raw = metadata?.chapterNumber;
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : -1;
}

export function sourcePath(
  metadata: Record<string, unknown> | null,
): string | null {
  const raw = metadata?.sourcePath;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
}

function serializedBytes(value: unknown): number {
  return Buffer.byteLength(JSON.stringify(value), 'utf8');
}

export function boundedSourcePath(
  metadata: Record<string, unknown> | null,
): string | null {
  const value = sourcePath(metadata);
  return value ? excerpt(value, 1200) : null;
}

export type ReadByteBudget = { targetBytes: number; maxBytes: number };

// Chapter/content reads have no size cap: the full content is returned
// unless the client explicitly pages with contentOffset/maxChars.
export const CHAPTER_PAGE_BYTE_BUDGET: ReadByteBudget = {
  targetBytes: Number.MAX_SAFE_INTEGER,
  maxBytes: Number.MAX_SAFE_INTEGER,
};

export function fitMarkdownActionResponse<T extends Record<string, unknown>>(
  requestedMaxChars: number,
  build: (appliedMaxChars: number) => T,
  continuationHintForPartial?: (response: T) => string | null,
  budget: ReadByteBudget = {
    targetBytes: STORY_READ_ACTION_TARGET_BYTES,
    maxBytes: STORY_READ_ACTION_BUDGET_BYTES,
  },
): T & {
  requestedMaxChars: number;
  appliedMaxChars: number;
  responseBudget: {
    maxSerializedBytes: number;
    serializedBytes: number;
    partial: boolean;
  };
  continuationHint: string | null;
} {
  let appliedMaxChars = requestedMaxChars;
  let response = build(appliedMaxChars);

  while (
    serializedBytes(response) > budget.targetBytes &&
    appliedMaxChars > STORY_READ_MIN_CHARS
  ) {
    const next = Math.max(
      STORY_READ_MIN_CHARS,
      Math.floor(appliedMaxChars * 0.7),
    );
    if (next === appliedMaxChars) break;
    appliedMaxChars = next;
    response = build(appliedMaxChars);
  }

  const partial =
    Boolean(response.truncated) || appliedMaxChars < requestedMaxChars;
  const responseBudget = {
    maxSerializedBytes: budget.maxBytes,
    serializedBytes: 0,
    partial,
  };
  const result = {
    ...response,
    requestedMaxChars,
    appliedMaxChars,
    responseBudget,
    continuationHint: partial
      ? continuationHintForPartial
        ? continuationHintForPartial(response)
        : 'Response was bounded for Action safety. Continue with a narrower query/chapter region instead of increasing maxChars.'
      : null,
  };

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const measured = serializedBytes(result);
    if (measured === responseBudget.serializedBytes) break;
    responseBudget.serializedBytes = measured;
  }

  return result;
}

export function fitContextActionBudget<
  T extends {
    canonLocks: unknown[];
    characters: unknown[];
    locations: unknown[];
    timeline: unknown[];
    recentApprovedManuscript: unknown[];
    openThreads: unknown[];
    relevantKnowledge: unknown[];
    epistemicLimits: unknown[];
    knownCharacterStates?: { characters: unknown[] };
    warnings: string[];
  },
>(packet: T) {
  const omitted: string[] = [];
  const reducers: Array<[string, () => boolean]> = [
    ['locations', () => packet.locations.pop() !== undefined],
    ['openThreads', () => packet.openThreads.pop() !== undefined],
    ['timeline', () => packet.timeline.pop() !== undefined],
    ['characters', () => packet.characters.pop() !== undefined],
    [
      'recentApprovedManuscript',
      () => packet.recentApprovedManuscript.pop() !== undefined,
    ],
    ['relevantKnowledge', () => packet.relevantKnowledge.pop() !== undefined],
    ['canonLocks', () => packet.canonLocks.pop() !== undefined],
    ['epistemicLimits', () => packet.epistemicLimits.pop() !== undefined],
    [
      'knownCharacterStates',
      () => packet.knownCharacterStates?.characters.pop() !== undefined,
    ],
  ];

  while (serializedBytes(packet) > STORY_CONTEXT_ACTION_TARGET_BYTES) {
    let reduced = false;
    for (const [section, reduce] of reducers) {
      if (!reduce()) continue;
      if (!omitted.includes(section)) omitted.push(section);
      reduced = true;
      break;
    }
    if (!reduced) break;
  }

  if (omitted.length) {
    packet.warnings.push(
      `Response budget removed lower-priority context from: ${omitted.join(', ')}. Retrieve those details with focused Actions if needed.`,
    );
  }

  const responseBudget = {
    maxSerializedBytes: STORY_CONTEXT_ACTION_BUDGET_BYTES,
    serializedBytes: 0,
    partial: omitted.length > 0,
    omittedSections: omitted,
  };
  const result = { ...packet, responseBudget };

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const measured = serializedBytes(result);
    if (measured === responseBudget.serializedBytes) break;
    responseBudget.serializedBytes = measured;
  }

  return result;
}
