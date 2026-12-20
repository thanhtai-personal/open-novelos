import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { AuthorMcpService } from '@server/root/modules/author-mcp/author-mcp.service';

const RESOURCE_URIS = {
  home: 'ui://novelos/author-hub-v23.html',
  outline: 'ui://novelos/outline-workspace-v3.html',
  chapters: 'ui://novelos/chapter-workspace-v3.html',
  review: 'ui://novelos/review-workspace-v3.html',
} as const;

async function withClient(
  service: AuthorMcpService,
  user: Parameters<AuthorMcpService['createServer']>[0],
  run: (client: Client) => Promise<void>,
): Promise<void> {
  const server = service.createServer(user);
  const client = new Client({
    name: 'surface-metadata-test',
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

describe('author MCP surface metadata', () => {
  it('publishes only the prompt Hub as the thread visual surface', async () => {
    const service = new AuthorMcpService(
      { webBaseUrl: 'https://app.example.com' } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await withClient(service, null, async (client) => {
      const tools = (await client.listTools()).tools;
      const byName = (name: string) => tools.find((tool) => tool.name === name);
      const listAuthorSurfaces = byName('list_author_surfaces');
      const showAuthorHub = byName('show_author_hub');
      const getStoryProgress = byName('getStoryProgress');
      const focusedToolNames = [
        'show_outline_workspace',
        'show_chapter_workspace',
        'show_review_workspace',
      ];

      expect(client.getInstructions()).toContain(
        'UI is a convenience, not an authority or data prerequisite',
      );
      expect(client.getInstructions()).toContain(
        'call show_author_hub once on the first NovelOS task',
      );
      expect(client.getInstructions()).toContain(
        'then continue the requested task using direct NovelOS tools',
      );
      expect(client.getInstructions()).toContain(
        'Author Hub is the only NovelOS visual surface',
      );
      expect(client.getInstructions()).toContain(
        'NovelOS Author Home (show_author_hub)',
      );
      expect(client.getInstructions()).not.toContain(
        'NovelOS Outline Workspace (show_outline_workspace)',
      );
      expect(client.getInstructions()).not.toContain(
        'Do not call show_author_hub automatically',
      );
      expect(client.getInstructions()).toContain(
        'Follow the live NovelOS creative workflow by default',
      );
      expect(client.getInstructions()).toContain(
        'When the author explicitly requests a chapter now and names creative steps to skip',
      );

      expect(showAuthorHub?.inputSchema.required ?? []).toEqual([]);
      expect(showAuthorHub?._meta?.ui).toEqual({
        resourceUri: RESOURCE_URIS.home,
      });
      expect(showAuthorHub?._meta?.['openai/ui']).toEqual({
        entrypoints: [{ type: 'thread' }],
      });
      expect(showAuthorHub?._meta?.['openai/outputTemplate']).toBe(
        RESOURCE_URIS.home,
      );
      expect(showAuthorHub?.description).toContain(
        'Read-only thread-panel launcher',
      );
      expect(showAuthorHub?.description).toContain(
        'Author Hub action launcher',
      );
      expect(showAuthorHub?.description).toContain(
        'call once on the first NovelOS task',
      );
      // These direct creative operations exist without invoking any render tool.
      expect(byName('prepareOutlineContext')).toBeDefined();
      expect(byName('createChapterDraft')).toBeDefined();
      expect(byName('getPendingReview')).toBeDefined();
      expect(showAuthorHub?.outputSchema).toMatchObject({
        properties: { authorHubVisible: { const: true } },
      });
      expect(listAuthorSurfaces?.description).toContain(
        'single NovelOS visual surface',
      );
      expect(getStoryProgress?.description).toContain(
        'Use getStoryProgress for progress/status analysis',
      );
      expect(getStoryProgress?.description).toContain(
        'Read CURRENT-project chapter/outline progress',
      );
      expect(getStoryProgress?.description).not.toContain(
        'visual dashboard or a broad project progress/status overview',
      );

      for (const toolName of focusedToolNames) {
        expect(byName(toolName)).toBeUndefined();
      }
      // Data/operation APIs remain; only their render entrypoints are removed.
      expect(byName('get_chapter_workspace_data')).toBeDefined();
      expect(byName('get_outline_workspace_data')).toBeDefined();
      expect(byName('get_review_workspace_data')).toBeDefined();
    });
  });

  it('serves only the prompt Hub resource without publishing focused resources', async () => {
    const service = new AuthorMcpService(
      { webBaseUrl: 'https://app.example.com' } as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await withClient(service, null, async (client) => {
      const home = await client.readResource({ uri: RESOURCE_URIS.home });
      expect(home.contents[0]).toMatchObject({
        uri: RESOURCE_URIS.home,
        mimeType: 'text/html;profile=mcp-app',
        _meta: {
          ui: {
            permissions: { clipboardWrite: {} },
          },
          'openai/ui': {
            preferredDisplayMode: 'fullscreen',
            availableDisplayModes: ['inline', 'fullscreen'],
          },
        },
      });
      // The component is served from the MCP resource, not from Studio.
      // A custom widget origin would have to be dedicated to this component.
      expect(home.contents[0]?._meta?.ui).not.toHaveProperty('domain');

      const published = await client.listResources();
      expect(published.resources.map((resource) => resource.uri)).toEqual([
        RESOURCE_URIS.home,
      ]);
      expect(published.resources[0]).toMatchObject({
        mimeType: 'text/html;profile=mcp-app',
      });
    });
  });

  it('lists stable surface routing and marks the rendered Home visible', async () => {
    const service = new AuthorMcpService(
      { webBaseUrl: 'https://app.example.com' } as never,
      {} as never,
      {} as never,
      {
        listCloudProjectsForUser: jest.fn().mockResolvedValue([
          {
            id: 'project-id',
            slug: 'project',
            name: 'Project',
            status: 'ACTIVE',
            knowledgeVersion: 3,
            revision: 7,
          },
        ]),
      } as never,
      {} as never,
    );

    await withClient(service, { id: 'author-id' } as never, async (client) => {
      const surfaces = await client.callTool({
        name: 'list_author_surfaces',
        arguments: {},
      });
      expect(surfaces.structuredContent).toMatchObject({
        selectionPolicy: {
          uiRequired: false,
          allowTextOnly: true,
          preferReuseOpenSurface: true,
          defaultSurfaceId: 'home',
        },
        surfaces: [
          {
            id: 'home',
            toolName: 'show_author_hub',
            displayMode: 'fullscreen',
            requiresProjectId: false,
          },
        ],
      });

      const result = await client.callTool({
        name: 'show_author_hub',
        arguments: {},
      });
      expect(result.structuredContent).toMatchObject({
        authorHubVisible: true,
        selectedProjectId: 'project-id',
      });
    });
  });
});
