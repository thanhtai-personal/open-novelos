import {
  encodeGraphQueryCursor,
  decodeGraphQueryCursor,
} from '@server/root/modules/story-query-graphql/story-query-graphql.graph-cursor';
describe('graph query cursor scope', () => {
  const scope = {
    projectId: 'p1',
    knowledgeVersion: 'kv_9',
    query: 'Long Giáp',
    kind: 'canon' as const,
  };
  it('binds filters, active project/version and snapshot', () => {
    const value = encodeGraphQueryCursor(scope, 'snapshot1', 2);
    expect(decodeGraphQueryCursor(scope, value)).toEqual({
      snapshotId: 'snapshot1',
      page: 2,
    });
    expect(() =>
      decodeGraphQueryCursor({ ...scope, query: 'Other' }, value),
    ).toThrow('GRAPHQL_CURSOR_INVALID_OR_STALE');
    expect(() =>
      decodeGraphQueryCursor({ ...scope, projectId: 'other' }, value),
    ).toThrow();
    expect(() =>
      decodeGraphQueryCursor({ ...scope, knowledgeVersion: 'kv_10' }, value),
    ).toThrow();
  });
});
