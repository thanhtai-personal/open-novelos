import { StoryQueryGraphqlService } from '@server/root/modules/story-query-graphql/story-query-graphql.service';
import { graphqlReadSchema } from '@server/root/modules/story-query-graphql/story-query-graphql.schema';
import { validate, parse } from 'graphql';
import { decodeStoryChapterCursor } from '@server/root/modules/story-query-graphql/story-query-graphql.cursor';

describe('StoryQueryGraphqlService', () => {
  const admin = { id: 'admin-1', role: 'admin', status: 'active' } as const;
  const originalFlag = process.env.MCP_GRAPHQL_READ_ENABLED;
  afterEach(() => {
    if (originalFlag === undefined) delete process.env.MCP_GRAPHQL_READ_ENABLED;
    else process.env.MCP_GRAPHQL_READ_ENABLED = originalFlag;
  });
  it('validates the curated schema', () => {
    expect(
      validate(
        graphqlReadSchema,
        parse('query Q { story { knowledgeVersion } }'),
      ),
    ).toHaveLength(0);
  });
  it('fetches only metadata, no chapter bodies and a scoped opaque cursor', async () => {
    process.env.MCP_GRAPHQL_READ_ENABLED = 'true';
    const projects = {
      resolveForUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        active_knowledge_version: 12,
      }),
    };
    const browse = {
      list: jest.fn().mockResolvedValue({
        items: [
          {
            syncId: 'd0ad992f-0699-5ca5-8576-82b777d32583',
            chapterNumber: 3,
            title: 'Three',
            status: 'APPROVED',
            sourceRef: 'manuscript/three.md',
            versionId: 'version-1',
          },
        ],
        nextCursor: '3:d0ad992f-0699-5ca5-8576-82b777d32583',
      }),
    };
    const service = new StoryQueryGraphqlService(
      projects as never,
      browse as never,
      {} as never,
      {} as never,
    );
    const output = await service.execute({
      user: admin as never,
      projectId: 'project-1',
      document:
        'query Q { story { knowledgeVersion chapters(first:2) { edges { node { title chapterNumber } } pageInfo { hasNextPage endCursor } } } }',
    });
    const data = output.data as {
      story: {
        knowledgeVersion: string;
        chapters: {
          edges: Array<{ node: { title: string; chapterNumber: number } }>;
          pageInfo: { hasNextPage: boolean; endCursor: string | null };
        };
      };
    };
    expect(data.story.knowledgeVersion).toBe('kv_12');
    const chapters = data.story.chapters;
    expect(chapters.edges[0].node).toEqual({
      title: 'Three',
      chapterNumber: 3,
    });
    expect(chapters.pageInfo.hasNextPage).toBe(true);
    expect(
      decodeStoryChapterCursor(
        { projectId: 'project-1', knowledgeVersion: 'kv_12', sort: 'ASC' },
        chapters.pageInfo.endCursor,
      ),
    ).toBe('3:d0ad992f-0699-5ca5-8576-82b777d32583');
    expect(projects.resolveForUser).toHaveBeenCalledWith(
      'admin-1',
      'project-1',
      false,
    );
    expect(browse.list).toHaveBeenCalledWith({
      projectId: 'project-1',
      recordType: 'DOCUMENT',
      subtype: 'CHAPTER',
      limit: 2,
      cursor: null,
      sort: 'chapter-asc',
    });
  });
  it('coalesces duplicate chapter pages across aliases, not different sorts', async () => {
    process.env.MCP_GRAPHQL_READ_ENABLED = 'true';
    const projects = {
      resolveForUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        active_knowledge_version: 12,
      }),
    };
    const browse = {
      list: jest.fn().mockResolvedValue({ items: [], nextCursor: null }),
    };
    const service = new StoryQueryGraphqlService(
      projects as never,
      browse as never,
      {} as never,
      {} as never,
    );
    const response = await service.execute({
      user: admin as never,
      projectId: 'project-1',
      document:
        'query Pages { story { a:chapters(first:2){pageInfo{hasNextPage}} b:chapters(first:2){edges{node{id}}} c:chapters(first:2,sort:DESC){pageInfo{endCursor}} } }',
    });
    expect(response.data).toEqual({
      story: {
        a: { pageInfo: { hasNextPage: false } },
        b: { edges: [] },
        c: { pageInfo: { endCursor: null } },
      },
    });
    expect(projects.resolveForUser).toHaveBeenCalledTimes(1);
    expect(browse.list).toHaveBeenCalledTimes(2);
    expect(browse.list).toHaveBeenCalledWith(
      expect.objectContaining({ sort: 'chapter-asc', limit: 2 }),
    );
    expect(browse.list).toHaveBeenCalledWith(
      expect.objectContaining({ sort: 'chapter-desc', limit: 2 }),
    );
  });

  it('does not reuse cached pages across separate authorized MCP calls', async () => {
    process.env.MCP_GRAPHQL_READ_ENABLED = 'true';
    const projects = {
      resolveForUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        active_knowledge_version: 12,
      }),
    };
    const browse = {
      list: jest.fn().mockResolvedValue({ items: [], nextCursor: null }),
    };
    const service = new StoryQueryGraphqlService(
      projects as never,
      browse as never,
      {} as never,
      {} as never,
    );
    const input = {
      user: admin as never,
      projectId: 'project-1',
      document:
        'query Pages { story { chapters(first:2){pageInfo{hasNextPage}} } }',
    };
    await service.execute(input);
    await service.execute(input);
    expect(browse.list).toHaveBeenCalledTimes(2);
    expect(projects.resolveForUser).toHaveBeenCalledTimes(2);
  });

  it('rejects invalid required variables and over-budget queries before project reads', async () => {
    process.env.MCP_GRAPHQL_READ_ENABLED = 'true';
    const projects = { resolveForUser: jest.fn() };
    const browse = { list: jest.fn() };
    const service = new StoryQueryGraphqlService(
      projects as never,
      browse as never,
      {} as never,
      {} as never,
    );
    const document =
      'query Pages($first:Int!) { story { chapters(first:$first){pageInfo{hasNextPage}} } }';
    for (const variables of [{ first: '3' }, { first: 0 }, { first: 21 }, {}]) {
      await expect(
        service.execute({
          user: admin as never,
          projectId: 'project-1',
          document,
          variables,
        }),
      ).rejects.toThrow('GRAPHQL_QUERY_NOT_ALLOWED');
    }
    await expect(
      service.execute({
        user: admin as never,
        projectId: 'project-1',
        document:
          'query Big { story { canon(query:"X",first:20){nodes{label}} entities(query:"Y",first:20){nodes{label}} } }',
      }),
    ).rejects.toThrow('GRAPHQL_QUERY_NOT_ALLOWED');
    expect(projects.resolveForUser).not.toHaveBeenCalled();
    expect(browse.list).not.toHaveBeenCalled();
  });

  it('never queries project if disabled', async () => {
    process.env.MCP_GRAPHQL_READ_ENABLED = 'false';
    const projects = { resolveForUser: jest.fn() };
    const service = new StoryQueryGraphqlService(
      projects as never,
      {} as never,
      {} as never,
      {} as never,
    );
    await expect(
      service.execute({
        user: admin as never,
        projectId: 'project-1',
        document: 'query Q { story { knowledgeVersion } }',
      }),
    ).rejects.toThrow('GRAPHQL_READ_DISABLED');
    expect(projects.resolveForUser).not.toHaveBeenCalled();
  });
});

describe('CP-07 GraphQL Character Projection read parity', () => {
  const flag = process.env.MCP_GRAPHQL_READ_ENABLED;
  beforeEach(() => {
    process.env.MCP_GRAPHQL_READ_ENABLED = 'true';
  });
  afterEach(() => {
    if (flag === undefined) delete process.env.MCP_GRAPHQL_READ_ENABLED;
    else process.env.MCP_GRAPHQL_READ_ENABLED = flag;
  });
  const user = { id: 'admin-1', role: 'admin', status: 'active' };
  const query =
    'query Projection($number:Int!) { story { characterProjections(chapterNumber:$number) { chapterNumber chapterVersionId projectionStatus isCurrent materialization projections { id characterId chapterVersionId stateAfterChapterJson stale evidence { excerptOrRange chapterVersionId } } } } }';
  function fixture(creativeVersion = 'edit-v3') {
    const projects = {
      resolveForUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        active_knowledge_version: 12,
      }),
    };
    const records = {
      getCreativeChapter: jest.fn().mockResolvedValue({
        document: { id: 'chapter-id' },
        version: { id: creativeVersion },
      }),
    };
    const workspace = {
      chapterTimelineDetailForUser: jest.fn().mockResolvedValue({
        point: {
          chapter: 3,
          chapterId: 'chapter-id',
          chapterVersionId: 'edit-v3',
          projectionStatus: 'current',
          sourceStatus: 'edit',
          isCurrent: true,
          unresolvedCharacters: [],
          unresolvedCorrections: [],
          projections: [
            {
              id: 'projection-v3',
              characterId: 'character-1',
              chapterVersionId: 'edit-v3',
              stateAfterChapter: { location: 'mountain' },
              evidence: [
                {
                  excerptOrRange: 'At the mountain.',
                  chapterVersionId: 'edit-v3',
                },
              ],
            },
          ],
        },
        profiles: [],
      }),
    };
    const service = new StoryQueryGraphqlService(
      projects as never,
      {} as never,
      {} as never,
      records as never,
      undefined,
      workspace as never,
    );
    return { service, projects, records, workspace };
  }
  it('uses the same timeline source and projection IDs as MCP inspection', async () => {
    const { service, workspace, records } = fixture();
    const response = await service.execute({
      user: user as never,
      projectId: 'project-1',
      document: query,
      variables: { number: 3 },
    });
    expect(response.data).toMatchObject({
      story: {
        characterProjections: {
          chapterNumber: 3,
          chapterVersionId: 'edit-v3',
          projectionStatus: 'current',
          isCurrent: true,
          materialization: 'TIMELINE_DERIVED',
          projections: [
            {
              id: 'projection-v3',
              characterId: 'character-1',
              chapterVersionId: 'edit-v3',
              stateAfterChapterJson: '{"location":"mountain"}',
              stale: false,
              evidence: [
                {
                  excerptOrRange: 'At the mountain.',
                  chapterVersionId: 'edit-v3',
                },
              ],
            },
          ],
        },
      },
    });
    expect(workspace.chapterTimelineDetailForUser).toHaveBeenCalledWith(
      'admin-1',
      'project-1',
      3,
    );
    expect(records.getCreativeChapter).toHaveBeenCalledWith(
      'project-1',
      'chapter-id',
      false,
    );
  });
  it('fails closed on mismatched selected chapter versions', async () => {
    const { service } = fixture('new-public-v4');
    const response = await service.execute({
      user: user as never,
      projectId: 'project-1',
      document: query,
      variables: { number: 3 },
    });
    expect(response.data).toMatchObject({
      story: {
        characterProjections: {
          chapterVersionId: 'edit-v3',
          projectionStatus: 'stale',
          isCurrent: false,
          projections: [],
          materialization: 'TIMELINE_DERIVED',
        },
      },
    });
  });
  it('does not mistake a missing chapter for empty verified projections', async () => {
    const { service, workspace, records } = fixture();
    workspace.chapterTimelineDetailForUser.mockResolvedValue({
      point: null,
      profiles: [],
    });
    const response = await service.execute({
      user: user as never,
      projectId: 'project-1',
      document: query,
      variables: { number: 3 },
    });
    expect(response.data).toMatchObject({
      story: {
        characterProjections: {
          projectionStatus: 'missing',
          isCurrent: false,
          projections: [],
        },
      },
    });
    expect(records.getCreativeChapter).not.toHaveBeenCalled();
  });
});
