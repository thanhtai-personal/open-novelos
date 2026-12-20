import { StoryQueryGraphqlService } from '@server/root/modules/story-query-graphql/story-query-graphql.service';
import { assertGraphqlReadQuery } from '@server/root/modules/story-query-graphql/story-query-graphql-query-policy';
import { projectVerifiedWorldState } from '@server/root/modules/story-query-graphql/story-query-graphql-world-state.policy';

describe('Verified GraphQL World State', () => {
  const initialFlag = process.env.MCP_GRAPHQL_READ_ENABLED;
  const admin = { id: 'admin-1', role: 'admin', status: 'active' };
  const operation =
    'query World($number: Int!) { story { worldState(chapterNumber:$number) { chapterNumber status settledThroughChapter source warnings } } }';

  beforeEach(() => {
    process.env.MCP_GRAPHQL_READ_ENABLED = 'true';
  });
  afterEach(() => {
    if (initialFlag === undefined) delete process.env.MCP_GRAPHQL_READ_ENABLED;
    else process.env.MCP_GRAPHQL_READ_ENABLED = initialFlag;
  });

  const previousCurrent = {
    converged: false, // Later chapters can remain unsettled.
    settledThroughChapter: 2,
    previousChapterWorldState: {
      status: 'current',
      afterChapter: 2,
      chapterVersionId: 'approved-v2',
      summary: 'Author-only history',
    },
    knownCharacterStates: {
      status: 'current',
      characters: [
        {
          name: 'Secret character',
          stateAfterChapter: { knownSecrets: ['Hidden'] },
        },
      ],
    },
  };

  function fixture(progress: unknown = previousCurrent) {
    const projects = {
      resolveForUser: jest.fn().mockResolvedValue({
        id: 'project-id',
        active_knowledge_version: 10,
      }),
    };
    const world = { convergence: jest.fn().mockResolvedValue(progress) };
    const service = new StoryQueryGraphqlService(
      projects as never,
      {} as never,
      {} as never,
      {} as never,
      world as never,
    );
    return { projects, world, service };
  }

  it('returns EMPTY for the first chapter without an expensive convergence read', async () => {
    const { service, world } = fixture();
    const result = await service.execute({
      user: admin as never,
      projectId: 'project-id',
      document: operation,
      variables: { number: 1 },
    });
    expect(result.data).toEqual({
      story: {
        worldState: {
          chapterNumber: 1,
          status: 'EMPTY',
          settledThroughChapter: 0,
          source: 'NO_PREDECESSOR',
          warnings: [],
        },
      },
    });
    expect(world.convergence).not.toHaveBeenCalled();
  });

  it('uses the authorized project and true predecessor evidence, never raw checkpoint prose', async () => {
    const { service, projects, world } = fixture();
    const result = await service.execute({
      user: admin as never,
      projectId: 'project-alias',
      document: operation,
      variables: { number: 3 },
    });
    expect(projects.resolveForUser).toHaveBeenCalledWith(
      'admin-1',
      'project-alias',
      false,
    );
    expect(world.convergence).toHaveBeenCalledTimes(1);
    expect(world.convergence).toHaveBeenCalledWith('project-id', undefined, 3);
    expect(result.data).toEqual({
      story: {
        worldState: {
          chapterNumber: 3,
          status: 'CURRENT',
          settledThroughChapter: 2,
          source: 'SETTLED_CHAPTER_END',
          warnings: [],
        },
      },
    });
    expect(JSON.stringify(result.data)).not.toContain('Secret character');
    expect(JSON.stringify(result.data)).not.toContain('Author-only history');
  });

  it('does not treat a settled predecessor as current if character projections are stale', () => {
    const result = projectVerifiedWorldState(
      {
        ...previousCurrent,
        knownCharacterStates: { status: 'unavailable', characters: [] },
      },
      3,
    );
    expect(result.status).toBe('UNAVAILABLE');
    expect(result.warnings).toContain('CHARACTER_PROJECTIONS_UNVERIFIED');
  });

  it('requires the complete settled prefix, not merely a matching previous chapter', () => {
    const result = projectVerifiedWorldState(
      {
        ...previousCurrent,
        settledThroughChapter: 1,
      },
      3,
    );
    expect(result.status).toBe('UNAVAILABLE');
    expect(result.settledThroughChapter).toBe(1);
    expect(result.warnings).toContain('SETTLED_PREFIX_INCOMPLETE');
  });

  it('marks a matching provisional replay without claiming it is settled', async () => {
    const { service } = fixture({
      converged: false,
      settledThroughChapter: 0,
      previousChapterWorldState: {
        status: 'unavailable',
        reason: 'PREVIOUS_CHAPTER_STATE_NOT_SETTLED',
      },
      knownCharacterStates: { status: 'unavailable' },
      provisionalChapterWorldState: {
        status: 'provisional',
        afterChapter: 2,
        summary: 'Private spoiler',
        sourceVersions: [
          { chapter: 1, versionId: 'RAW-1' },
          { chapter: 2, versionId: 'EDIT-2' },
        ],
      },
    });
    const result = await service.execute({
      user: admin as never,
      projectId: 'project-id',
      document: operation,
      variables: { number: 3 },
    });
    const data = result.data as {
      story: {
        worldState: {
          status: string;
          source: string;
          warnings: string[];
        };
      };
    };
    expect(data.story.worldState.status).toBe('PROVISIONAL');
    expect(data.story.worldState.source).toBe('PROVISIONAL_REPLAY');
    expect(data.story.worldState.warnings).toContain('PROVISIONAL_WORLD_STATE');
    expect(JSON.stringify(result.data)).not.toContain('Private spoiler');
  });

  it('rejects provisional replay with missing version provenance', () => {
    const missingVersions = projectVerifiedWorldState(
      {
        previousChapterWorldState: { status: 'unavailable' },
        knownCharacterStates: { status: 'unavailable' },
        settledThroughChapter: 0,
        provisionalChapterWorldState: {
          status: 'provisional',
          afterChapter: 2,
          sourceVersions: [],
        },
      },
      3,
    );
    expect(missingVersions.status).toBe('UNAVAILABLE');
    expect(missingVersions.source).toBe('NONE');
  });

  it('does not run a costly resolver when worldState is not selected', async () => {
    const { service, world } = fixture();
    await service.execute({
      user: admin as never,
      projectId: 'project-id',
      document: 'query Simple { story { knowledgeVersion } }',
    });
    expect(world.convergence).not.toHaveBeenCalled();
  });

  it('rejects out-of-range chapter numbers and duplicate costly requests before authorization', async () => {
    const { service, projects, world } = fixture();
    for (const number of [0, -1, 10001]) {
      await expect(
        service.execute({
          user: admin as never,
          projectId: 'project-id',
          document: operation,
          variables: { number },
        }),
      ).rejects.toThrow('GRAPHQL_QUERY_NOT_ALLOWED');
    }
    const duplicate =
      'query Q { story { a:worldState(chapterNumber:3) { status } b:worldState(chapterNumber:4) { status } } }';
    expect(() => assertGraphqlReadQuery({ document: duplicate })).toThrow(
      'GRAPHQL_QUERY_NOT_ALLOWED',
    );
    await expect(
      service.execute({
        user: admin as never,
        projectId: 'project-id',
        document: duplicate,
      }),
    ).rejects.toThrow('GRAPHQL_QUERY_NOT_ALLOWED');
    expect(projects.resolveForUser).not.toHaveBeenCalled();
    expect(world.convergence).not.toHaveBeenCalled();
  });

  it('fails closed on a convergence error instead of implying there is no world state', async () => {
    const { service, world } = fixture();
    world.convergence.mockRejectedValue(new Error('private DB error message'));
    await expect(
      service.execute({
        user: admin as never,
        projectId: 'project-id',
        document: operation,
        variables: { number: 3 },
      }),
    ).rejects.toThrow('GRAPHQL_QUERY_FAILED');
  });
});
