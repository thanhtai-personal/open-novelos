export type GraphqlCursorScope = {
  projectId: string;
  knowledgeVersion: string;
  sort: 'ASC' | 'DESC';
};

export function encodeStoryChapterCursor(
  scope: GraphqlCursorScope,
  position: string,
): string {
  return Buffer.from(
    JSON.stringify({ v: 1, ...scope, position }),
    'utf8',
  ).toString('base64url');
}

export function decodeStoryChapterCursor(
  scope: GraphqlCursorScope,
  opaque: string | null,
): string | null {
  if (!opaque) return null;
  try {
    if (opaque.length > 600 || !/^[A-Za-z0-9_-]+$/u.test(opaque))
      throw new Error();
    const parsed: unknown = JSON.parse(
      Buffer.from(opaque, 'base64url').toString('utf8'),
    );
    if (!parsed || typeof parsed !== 'object') throw new Error();
    const value = parsed as Record<string, unknown>;
    if (
      value.v !== 1 ||
      value.projectId !== scope.projectId ||
      value.knowledgeVersion !== scope.knowledgeVersion ||
      value.sort !== scope.sort ||
      typeof value.position !== 'string' ||
      value.position.length > 150 ||
      !/^(?:x|\d+):[0-9a-fA-F-]{36}$/u.test(value.position)
    )
      throw new Error();
    return value.position;
  } catch {
    throw new Error('GRAPHQL_CURSOR_INVALID_OR_STALE');
  }
}
