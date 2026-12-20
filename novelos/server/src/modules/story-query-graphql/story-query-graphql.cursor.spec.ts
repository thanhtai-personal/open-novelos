import {
  decodeStoryChapterCursor,
  encodeStoryChapterCursor,
} from '@server/root/modules/story-query-graphql/story-query-graphql.cursor';
describe('Bound cursors', () => {
  const scope = {
    projectId: 'p1',
    knowledgeVersion: 'kv_12',
    sort: 'ASC' as const,
  };
  it('matches only the original project, knowledge version and sort order', () => {
    const opaque = encodeStoryChapterCursor(
      scope,
      '5:d0ad992f-0699-5ca5-8576-82b777d32583',
    );
    expect(decodeStoryChapterCursor(scope, opaque)).toContain('5:');
    expect(() =>
      decodeStoryChapterCursor({ ...scope, projectId: 'p2' }, opaque),
    ).toThrow('GRAPHQL_CURSOR_INVALID_OR_STALE');
    expect(() =>
      decodeStoryChapterCursor({ ...scope, knowledgeVersion: 'kv_13' }, opaque),
    ).toThrow('GRAPHQL_CURSOR_INVALID_OR_STALE');
    expect(() =>
      decodeStoryChapterCursor({ ...scope, sort: 'DESC' }, opaque),
    ).toThrow('GRAPHQL_CURSOR_INVALID_OR_STALE');
  });
  it('rejects malformed/oversized cursor and allows first page', () => {
    expect(decodeStoryChapterCursor(scope, null)).toBeNull();
    expect(() => decodeStoryChapterCursor(scope, 'x'.repeat(800))).toThrow();
  });
});
