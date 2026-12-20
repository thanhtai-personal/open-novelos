import { storyError } from '@server/root/modules/story-workflow/story-error.util';

export function formatKnowledgeVersion(version: number): string {
  return `kv_${Math.max(0, Math.trunc(version))}`;
}

export function parseKnowledgeVersion(value: string): number {
  const match = /^kv_(\d+)$/.exec(value.trim());
  if (!match) {
    throw storyError(
      'KNOWLEDGE_VERSION_MISMATCH',
      'knowledgeVersion must use kv_<number> format',
    );
  }
  return Number(match[1]);
}

/**
 * Cloud graph snapshots may contain the numeric knowledge version ("1377"),
 * while story reads expose the same generation as "kv_1377".
 * Compare only valid versions; null/invalid values must never pass freshness.
 */
export function knowledgeVersionsMatch(
  source: string | null | undefined,
  snapshot: string | null | undefined,
): boolean {
  const normalize = (value: string | null | undefined): string | null => {
    const match =
      typeof value === 'string'
        ? /^(?:kv_)?(0|[1-9][0-9]*)$/.exec(value.trim())
        : null;
    return match?.[1] ?? null;
  };
  const sourceVersion = normalize(source);
  return sourceVersion !== null && sourceVersion === normalize(snapshot);
}
