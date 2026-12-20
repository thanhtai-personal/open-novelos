export type GraphQueryCursorScope = {
  projectId: string;
  knowledgeVersion: string;
  query: string;
  kind: 'canon' | 'entities' | 'graph';
};

export function encodeGraphQueryCursor(
  scope: GraphQueryCursorScope,
  snapshotId: string,
  page: number,
): string {
  return Buffer.from(
    JSON.stringify({ version: 1, ...scope, snapshotId, page }),
    'utf8',
  ).toString('base64url');
}

export function decodeGraphQueryCursor(
  scope: GraphQueryCursorScope,
  opaque: string | null,
): { snapshotId: string | null; page: number } {
  if (!opaque) return { snapshotId: null, page: 1 };
  try {
    if (opaque.length > 1800 || !/^[A-Za-z0-9_-]+$/u.test(opaque))
      throw new Error();
    const value: unknown = JSON.parse(
      Buffer.from(opaque, 'base64url').toString('utf8'),
    );
    if (!value || typeof value !== 'object') throw new Error();
    const v = value as Record<string, unknown>;
    if (
      v.version !== 1 ||
      v.projectId !== scope.projectId ||
      v.knowledgeVersion !== scope.knowledgeVersion ||
      v.query !== scope.query ||
      v.kind !== scope.kind ||
      typeof v.snapshotId !== 'string' ||
      !Number.isInteger(v.page) ||
      Number(v.page) < 2 ||
      Number(v.page) > 100
    )
      throw new Error();
    return { snapshotId: v.snapshotId, page: Number(v.page) };
  } catch {
    throw new Error('GRAPHQL_CURSOR_INVALID_OR_STALE');
  }
}
