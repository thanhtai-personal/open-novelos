export const CANON_READ_BUDGET = Object.freeze({
  policyVersion: 2,
  mode: 'TASK_SCOPED_EVIDENCE' as const,
  maxRequiredRoutingSources: 1,
  maxCharsPerRoutingRead: 2400,
  ownerSelection: 'USED_BY_CURRENT_BATCH_ONLY' as const,
  longFileStrategy: 'INDEX_THEN_FOCUSED_OWNER_READ' as const,
  fullReadPolicy: 'ONLY_WHEN_CONTIGUOUS_CONTEXT_REQUIRED' as const,
  splitStructuredOwnersWhenSafe: true,
  splitRequiresStableIndexReferences: true,
});

type RoutingRow = {
  document: {
    id: string;
    metadata_json: Record<string, unknown> | null;
  };
};

function normalizedPath(metadata: Record<string, unknown> | null): string {
  const sourcePath = metadata?.sourcePath;
  return (typeof sourcePath === 'string' ? sourcePath : '')
    .replaceAll('\\', '/')
    .replace(/^\/+|\/+$/gu, '')
    .toLocaleLowerCase('en-US');
}

function routingRank(row: RoutingRow): number {
  const metadata = row.document.metadata_json;
  if (metadata?.primaryCanonRouting === true) return 10_000;

  const path = normalizedPath(metadata);
  const conventionalRank =
    path === 'canon/index_tra_cuu_source.md' ||
    path === 'index_tra_cuu_source.md'
      ? 300
      : path === 'canon/readme.md'
        ? 200
        : path === 'canon/05-dan-y/readme.md'
          ? 100
          : 0;
  return conventionalRank;
}

/**
 * Selects the smallest stable routing evidence set. Routing indexes point to
 * owners; they are not all independent canon owners that must be reread for
 * every batch. Long structured owners should be reached through an index and
 * focused reads; splitting is preferred only when semantic ownership remains
 * clear and stable references can be preserved.
 */
export function selectCanonRoutingPlan<T extends RoutingRow>(rows: T[]) {
  const ranked = [...rows].sort(
    (left, right) =>
      routingRank(right) - routingRank(left) ||
      normalizedPath(left.document.metadata_json).localeCompare(
        normalizedPath(right.document.metadata_json),
      ) ||
      left.document.id.localeCompare(right.document.id),
  );
  const required = ranked.slice(0, CANON_READ_BUDGET.maxRequiredRoutingSources);
  const requiredIds = new Set(required.map(({ document }) => document.id));

  return {
    required,
    deferred: rows.filter(({ document }) => !requiredIds.has(document.id)),
    budget: CANON_READ_BUDGET,
  };
}
