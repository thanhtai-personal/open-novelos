import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { AuthorMcpService } from '@server/root/modules/author-mcp/author-mcp.service';

async function withClient(
  service: AuthorMcpService,
  user: Parameters<AuthorMcpService['createServer']>[0],
  run: (client: Client) => Promise<void>,
): Promise<void> {
  const server = service.createServer(user);
  const client = new Client({
    name: 'author-data-metadata-test',
    version: '1.0.0',
  });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
  try {
    await run(client);
  } finally {
    await client.close();
    await server.close();
  }
}

describe('author MCP app-only data and action tools', () => {
  it('keeps workspace data and actions visible only to the app', async () => {
    const service = new AuthorMcpService(
      { webBaseUrl: 'https://app.example.com' } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await withClient(service, null, async (client) => {
      const tools = (await client.listTools()).tools;
      for (const name of [
        'get_author_home_data',
        'get_outline_workspace_data',
        'get_chapter_workspace_data',
        'get_chapter_content_page',
        'get_review_workspace_data',
        'start_author_activity',
      ]) {
        const tool = tools.find((candidate) => candidate.name === name);
        expect(tool?._meta?.ui).toEqual({ visibility: ['app'] });
        expect(tool?._meta?.['openai/widgetAccessible']).toBe(true);
        expect(tool?._meta).not.toHaveProperty('openai/visibility');
      }
    });
  });

  it('loads Outline data from the same live Cloud projection as Home', async () => {
    const operations = {
      run: jest.fn((_user: unknown, request: { operation: string }) => {
        if (request.operation === 'getActiveOutline') return null;
        if (request.operation === 'getStoryProgress') {
          return {
            outlineSufficiency: {
              readyForChapterMap: false,
              missingResolution: ['current_outline_missing'],
            },
          };
        }
        return {};
      }),
    };
    const workspaces = {
      listCloudProjectsForUser: jest.fn().mockResolvedValue([
        {
          id: 'project-id',
          slug: 'project',
          name: 'Project',
          status: 'ACTIVE',
          knowledgeVersion: 12,
          revision: 3,
        },
      ]),
      listOutlineRecordsForUser: jest.fn().mockResolvedValue({
        project: { id: 'project-id' },
        records: [
          {
            syncId: 'outline-sync',
            cloudId: 'outline-doc',
            recordType: 'DOCUMENT',
            subtype: 'ARC_OUTLINE',
            title: 'Current outline',
            sourceRef: 'canon/05-dan-y/current.md',
            status: 'APPROVED',
            versionId: 'outline-v2',
            deleted: false,
            contentJson: {
              resolutionLevel: 2,
              outlineUnits: [
                {
                  stableId: 'l2-1',
                  type: 'major-arc',
                  title: 'Live Cloud outline node',
                  order: 1,
                },
              ],
            },
          },
        ],
      }),
    };
    const activities = { listForProject: jest.fn().mockResolvedValue([]) };
    const storyGraph = {
      readActive: jest.fn().mockResolvedValue({
        snapshot: { id: 'snapshot-1', source_knowledge_version: 'kv_12' },
        nodes: [],
        edges: [],
      }),
    };
    const storyReviews = {
      listForProject: jest.fn().mockResolvedValue([
        {
          id: 'review-rejected',
          targetId: 'outline-doc',
          status: 'REJECTED',
          title: 'Rejected refinement',
          proposalOutline: {
            versionId: 'proposal-v1',
            versionStatus: 'REJECTED',
            resolutionLevel: 3,
            outlineUnits: [
              {
                stableId: 'rejected-1',
                type: 'event',
                title: 'Rejected unit 1',
                order: 1,
              },
              {
                stableId: 'rejected-2',
                type: 'event',
                title: 'Rejected unit 2',
                order: 2,
              },
            ],
          },
        },
      ]),
    };
    const service = new AuthorMcpService(
      { webBaseUrl: 'https://app.example.com' } as never,
      {} as never,
      operations as never,
      workspaces as never,
      activities as never,
      storyGraph as never,
      storyReviews as never,
    );

    await withClient(service, { id: 'author-id' } as never, async (client) => {
      const result = await client.callTool({
        name: 'get_outline_workspace_data',
        arguments: { projectId: 'project-id' },
      });
      expect(result.structuredContent).toMatchObject({
        projection: {
          source: 'ACTIVE_STORY_GRAPH',
          snapshotId: 'snapshot-1',
          counts: { current: 1, pending: 0, superseded: 0, rejected: 1 },
        },
        nextAction: { id: 'resolve_outline_authority', disabled: true },
      });
      expect((result.structuredContent as { units: unknown[] }).units).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            stableId: 'l2-1',
            title: 'Live Cloud outline node',
            documentId: 'outline-doc',
            versionId: 'outline-v2',
            statusGroup: 'current',
          }),
          expect.objectContaining({
            stableId: 'rejected-1',
            reviewId: 'review-rejected',
            statusGroup: 'rejected',
          }),
        ]),
      );
      expect(workspaces.listOutlineRecordsForUser).toHaveBeenCalledWith(
        'author-id',
        'project-id',
      );
      expect(storyGraph.readActive).toHaveBeenCalledWith('project-id');
      expect(storyReviews.listForProject).toHaveBeenCalledWith(
        'project-id',
        'OUTLINE_LIFECYCLE',
      );
    });
  });

  it('returns a deterministic daily action from live project state', async () => {
    const operations = {
      run: jest.fn((_user: unknown, request: Record<string, unknown>) => {
        if (request.operation === 'getStoryProgress') {
          return {
            knowledgeVersion: 'kv-1',
            project: { id: 'project-id', name: 'Project' },
            chapterization: { status: 'UNCHAPTERIZED', chapterCount: 0 },
            chapterProgress: {},
            activeOutline: null,
            outlineSufficiency: { readyForChapterMap: false },
            latestApprovedChapter: null,
            nextSuggestedChapterNumber: null,
          };
        }
        if (request.operation === 'workflowPermission') return { reviews: [] };
        if (request.operation === 'listStoryChapters') return { items: [] };
        throw new Error('Unexpected operation: ' + String(request.operation));
      }),
    };
    const activities = { listForProject: jest.fn().mockResolvedValue([]) };
    const service = new AuthorMcpService(
      { webBaseUrl: 'https://app.example.com' } as never,
      {} as never,
      operations as never,
      {} as never,
      activities as never,
    );

    await withClient(service, { id: 'author-id' } as never, async (client) => {
      const result = await client.callTool({
        name: 'get_author_home_data',
        arguments: { projectId: 'project-id' },
      });
      expect(result.structuredContent).toMatchObject({
        project: { id: 'project-id' },
        currentChapter: null,
        nextSuggestedChapterNumber: null,
        actions: { primary: { id: 'start_outline', workspace: 'outline' } },
      });
      expect(activities.listForProject).toHaveBeenCalledWith({
        projectId: 'project-id',
        authorUserId: 'author-id',
        limit: 8,
      });
    });
  });
});
