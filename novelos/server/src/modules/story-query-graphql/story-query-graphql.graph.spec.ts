import { StoryQueryGraphqlService } from '@server/root/modules/story-query-graphql/story-query-graphql.service';

describe('Read-only graph projection', () => {
  const originalFlag = process.env.MCP_GRAPHQL_READ_ENABLED;
  const user = { id: 'admin', role: 'admin', status: 'active' };
  beforeEach(() => {
    process.env.MCP_GRAPHQL_READ_ENABLED = 'true';
  });
  afterEach(() => {
    if (originalFlag === undefined) delete process.env.MCP_GRAPHQL_READ_ENABLED;
    else process.env.MCP_GRAPHQL_READ_ENABLED = originalFlag;
  });
  function fixture(page: Record<string, unknown>) {
    const projects = {
      resolveForUser: jest.fn().mockResolvedValue({
        id: 'p1',
        active_knowledge_version: 4,
      }),
    };
    const graph = { searchActiveNodes: jest.fn().mockResolvedValue(page) };
    return {
      graph,
      service: new StoryQueryGraphqlService(
        projects as never,
        {} as never,
        graph as never,
        {} as never,
      ),
    };
  }
  it('shares identical graph search requests across aliases without merging different filters', async () => {
    const { service, graph } = fixture({
      items: [],
      graphSnapshotId: 'snapshot-1',
      sourceKnowledgeVersion: 'kv_4',
      searchStatus: 'NO_MATCHES',
      pagination: {
        page: 1,
        pageSize: 3,
        hasNext: false,
        total: 0,
        totalPages: 0,
      },
    });
    const result = await service.execute({
      user: user as never,
      projectId: 'p1',
      document:
        'query Q { story { a:canon(query:"Long Giáp",first:3) { searchStatus } b:canon(query:"Long Giáp",first:3) { graphSnapshotId } } }',
    });
    expect(result.data).toEqual({
      story: {
        a: { searchStatus: 'NO_MATCHES' },
        b: { graphSnapshotId: 'snapshot-1' },
      },
    });
    expect(graph.searchActiveNodes).toHaveBeenCalledTimes(1);
    expect(graph.searchActiveNodes).toHaveBeenCalledWith('p1', {
      query: 'Long Giáp',
      page: 1,
      pageSize: 3,
      kinds: ['canon'],
    });
  });

  it('coalesces whitespace-equivalent graph searches without merging filters', async () => {
    const { service, graph } = fixture({
      items: [],
      graphSnapshotId: 'snapshot-1',
      sourceKnowledgeVersion: 'kv_4',
      searchStatus: 'NO_MATCHES',
      pagination: {
        page: 1,
        pageSize: 3,
        hasNext: false,
        total: 0,
        totalPages: 0,
      },
    });
    const response = await service.execute({
      user: user as never,
      projectId: 'p1',
      document:
        'query Q { story { first:canon(query:" Long Giáp ",first:3) { searchStatus } second:canon(query:"Long Giáp",first:3) { graphSnapshotId } other:canon(query:"Another",first:3) { searchStatus } } }',
    });
    expect(response.data).toEqual({
      story: {
        first: { searchStatus: 'NO_MATCHES' },
        second: { graphSnapshotId: 'snapshot-1' },
        other: { searchStatus: 'NO_MATCHES' },
      },
    });
    expect(graph.searchActiveNodes).toHaveBeenCalledTimes(2);
    expect(graph.searchActiveNodes).toHaveBeenCalledWith('p1', {
      query: 'Long Giáp',
      page: 1,
      pageSize: 3,
      kinds: ['canon'],
    });
  });

  it('rejects high-cost search batches before hitting the database', async () => {
    const { service, graph } = fixture({
      items: [],
      graphSnapshotId: null,
      sourceKnowledgeVersion: null,
      searchStatus: 'GRAPH_NOT_SYNCHRONIZED',
      pagination: {
        page: 1,
        pageSize: 20,
        hasNext: false,
        total: 0,
        totalPages: 0,
      },
    });
    await expect(
      service.execute({
        user: user as never,
        projectId: 'p1',
        document:
          'query Q { story { a:canon(query:"X",first:20){ nodes { label } } b:entities(query:"Y",first:20){nodes{label}} } }',
      }),
    ).rejects.toThrow('GRAPHQL_QUERY_NOT_ALLOWED');
    expect(graph.searchActiveNodes).not.toHaveBeenCalled();
  });

  it('returns only selected active canon graph fields without text bodies', async () => {
    const { service, graph } = fixture({
      items: [
        {
          id: 'n1',
          label: 'Canon One',
          kind: 'canon',
          subtype: 'CANON',
          status: 'ACTIVE',
          stableId: 'canon-1',
          contentVersionId: 'v1',
          provenance: { sourcePath: 'canon/a.md' },
        },
      ],
      graphSnapshotId: 's1',
      sourceKnowledgeVersion: 'kv_4',
      searchStatus: 'MATCHES',
      pagination: {
        page: 1,
        pageSize: 3,
        hasNext: false,
        total: 1,
        totalPages: 1,
      },
    });
    const result = await service.execute({
      user: user as never,
      projectId: 'p1',
      document:
        'query Q { story { canon(query:"Long Giáp",first:3) { nodes { label stableId } searchStatus graphSnapshotId } } }',
    });
    expect(result.data).toEqual({
      story: {
        canon: {
          nodes: [{ label: 'Canon One', stableId: 'canon-1' }],
          searchStatus: 'MATCHES',
          graphSnapshotId: 's1',
        },
      },
    });
    expect(graph.searchActiveNodes).toHaveBeenCalledWith('p1', {
      query: 'Long Giáp',
      page: 1,
      pageSize: 3,
      kinds: ['canon'],
    });
  });
  it('does not pretend an out-of-date graph is current canon evidence', async () => {
    const { service } = fixture({
      items: [
        {
          id: 'n1',
          label: 'Old',
          kind: 'canon',
          subtype: 'CANON',
          status: 'ACTIVE',
          stableId: 'a',
          contentVersionId: 'old',
          provenance: { sourcePath: 'a' },
        },
      ],
      graphSnapshotId: 'snapshot-old',
      sourceKnowledgeVersion: 'kv_3',
      searchStatus: 'MATCHES',
      pagination: {
        page: 1,
        pageSize: 3,
        hasNext: false,
        total: 1,
        totalPages: 1,
      },
    });
    const result = await service.execute({
      user: user as never,
      projectId: 'p1',
      document:
        'query Q { story { canon(query:"Old") { nodes { label } searchStatus } } }',
    });
    expect(result.data).toEqual({
      story: { canon: { nodes: [], searchStatus: 'GRAPH_STALE' } },
    });
  });
  it('fails closed if an active graph snapshot has no source knowledge version', async () => {
    const { service } = fixture({
      items: [
        {
          id: 'n1',
          label: 'Unchecked',
          kind: 'canon',
          subtype: 'CANON',
          status: 'ACTIVE',
          stableId: 'u',
          contentVersionId: 'v',
          provenance: { sourcePath: 'canon/unchecked.md' },
        },
      ],
      graphSnapshotId: 'active-snapshot-without-version',
      sourceKnowledgeVersion: null,
      searchStatus: 'MATCHED',
      pagination: {
        page: 1,
        pageSize: 3,
        hasNext: false,
        total: 1,
        totalPages: 1,
      },
    });
    const result = await service.execute({
      user: user as never,
      projectId: 'p1',
      document:
        'query Q { story { canon(query:"Unverified") { searchStatus nodes { label } } } }',
    });
    expect(result.data).toEqual({
      story: { canon: { searchStatus: 'GRAPH_STALE', nodes: [] } },
    });
  });

  it('exposes graph not synchronized distinctly from an empty search', async () => {
    const { service } = fixture({
      items: [],
      graphSnapshotId: null,
      sourceKnowledgeVersion: null,
      searchStatus: 'GRAPH_NOT_SYNCHRONIZED',
      pagination: {
        page: 1,
        pageSize: 5,
        hasNext: false,
        total: 0,
        totalPages: 0,
      },
    });
    const result = await service.execute({
      user: user as never,
      projectId: 'p1',
      document:
        'query Q { story { entities(query:"Somebody") { searchStatus nodes { label } } } }',
    });
    expect(result.data).toEqual({
      story: {
        entities: { searchStatus: 'GRAPH_NOT_SYNCHRONIZED', nodes: [] },
      },
    });
  });
});
