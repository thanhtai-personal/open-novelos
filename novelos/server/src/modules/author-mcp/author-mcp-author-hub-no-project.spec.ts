import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { AuthorMcpService } from '@server/root/modules/author-mcp/author-mcp.service';

describe('Author MCP no-project Home', () => {
  it('returns the read-only Studio URL when the authenticated account has no projects', async () => {
    const service = new AuthorMcpService(
      { webBaseUrl: 'https://app.example.com/' } as never,
      {} as never,
      {} as never,
      { listCloudProjectsForUser: jest.fn().mockResolvedValue([]) } as never,
      {} as never,
    );
    const server = service.createServer({
      id: 'author-id',
      email: 'author@example.com',
      displayName: 'Author',
    } as never);
    const client = new Client({ name: 'no-project-test', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();

    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    try {
      const tools = await client.listTools();
      const showAuthorHub = tools.tools.find(
        (tool) => tool.name === 'show_author_hub',
      );
      const result = await client.callTool({
        name: 'show_author_hub',
        arguments: {},
      });

      expect(showAuthorHub?.outputSchema).toMatchObject({
        properties: { studioUrl: { type: 'string', format: 'uri' } },
      });
      expect(result.structuredContent).toMatchObject({
        authorHubVisible: true,
        projects: [],
        selectedProjectId: null,
        studioUrl: 'https://app.example.com/projects',
      });
    } finally {
      await client.close();
      await server.close();
    }
  });
});
