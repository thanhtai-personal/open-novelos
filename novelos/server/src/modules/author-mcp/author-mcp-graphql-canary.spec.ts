import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { AuthorMcpService } from '@server/root/modules/author-mcp/author-mcp.service';

describe('GraphQL Author MCP canary', () => {
  const prior = process.env.MCP_GRAPHQL_READ_ENABLED;
  afterEach(() => {
    if (prior === undefined) delete process.env.MCP_GRAPHQL_READ_ENABLED;
    else process.env.MCP_GRAPHQL_READ_ENABLED = prior;
  });

  async function attach(role: 'editor' | 'admin', enabled: boolean) {
    process.env.MCP_GRAPHQL_READ_ENABLED = enabled ? 'true' : 'false';
    const query = {
      execute: jest.fn().mockResolvedValue({
        data: { story: { knowledgeVersion: 'kv_3' } },
        meta: {
          projectId: 'project-1',
          knowledgeVersion: 'kv_3',
          responseBytes: 42,
          partial: false,
        },
      }),
    };
    const server = new AuthorMcpService(
      { webBaseUrl: 'https://novelos.test' } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      undefined,
      undefined,
      query as never,
    ).createServer({
      id: 'author-1',
      email: 'admin@example.com',
      displayName: 'Author',
      role,
      status: 'active',
      avatarUrl: null,
    } as never);
    const client = new Client({
      name: 'graphql-canary-test',
      version: '1.0.0',
    });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    await Promise.all([
      client.connect(clientTransport),
      server.connect(serverTransport),
    ]);
    return { client, server, query };
  }

  it('does not alter the editor toolset or feature-off admin toolset', async () => {
    for (const [role, enabled] of [
      ['editor', true],
      ['admin', false],
    ] as const) {
      const { client, server } = await attach(role, enabled);
      try {
        expect(
          (await client.listTools()).tools.some(
            (tool) => tool.name === 'query_story_data',
          ),
        ).toBe(false);
      } finally {
        await client.close();
        await server.close();
      }
    }
  });

  it('registers one read-only authorized tool and returns structured data only once', async () => {
    const { client, server, query } = await attach('admin', true);
    try {
      const tools = (await client.listTools()).tools;
      const tool = tools.find((item) => item.name === 'query_story_data');
      expect(tool).toBeDefined();
      expect(tool?.annotations?.readOnlyHint).toBe(true);
      expect(tool?.annotations?.destructiveHint).toBe(false);
      const result = await client.callTool({
        name: 'query_story_data',
        arguments: {
          projectId: 'project-1',
          document: 'query Q { story { knowledgeVersion } }',
        },
      });
      expect(result.structuredContent).toEqual({
        data: { story: { knowledgeVersion: 'kv_3' } },
        meta: {
          projectId: 'project-1',
          knowledgeVersion: 'kv_3',
          responseBytes: 42,
          partial: false,
        },
      });
      expect(result.content).toEqual([
        {
          type: 'text',
          text: 'NovelOS read query completed. See structuredContent.',
        },
        { type: 'text', text: JSON.stringify(result.structuredContent) },
      ]);
      expect(query.execute).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: 'project-1',
          user: expect.objectContaining({ id: 'author-1' }),
        }),
      );
    } finally {
      await client.close();
      await server.close();
    }
  });
});
