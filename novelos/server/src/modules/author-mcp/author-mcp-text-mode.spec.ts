import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import {
  AuthorMcpService,
  type AuthorMcpServerOptions,
} from '@server/root/modules/author-mcp/author-mcp.service';
import {
  parseAuthorMcpTextMode,
  structuredContentText,
  withoutStructuredContentMirror,
} from '@server/root/modules/author-mcp/author-mcp-tool-result';

const bytes = (value: unknown) =>
  Buffer.byteLength(JSON.stringify(value), 'utf8');

async function withClient<T>(
  options: AuthorMcpServerOptions,
  run: (client: Client) => Promise<T>,
) {
  const operations = {
    run: jest.fn().mockResolvedValue({
      items: Array.from({ length: 20 }, (_, index) => ({
        id: `idea-${index}`,
        title: `Ý tưởng ${index}`,
        summary: 'Một ý tưởng cho chương sau. '.repeat(6),
      })),
    }),
  };
  const service = new AuthorMcpService(
    { webBaseUrl: 'https://app.example.com' } as never,
    {} as never,
    operations as never,
    {} as never,
    {} as never,
  );
  const server = service.createServer(
    {
      id: 'author-id',
      email: 'author@example.com',
      displayName: 'Author',
      role: 'editor',
      status: 'active',
      avatarUrl: null,
    },
    'claude-client',
    null,
    options,
  );
  const client = new Client({ name: 'text-client', version: '1.0.0' });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
  try {
    return await run(client);
  } finally {
    await client.close();
    await server.close();
  }
}

const texts = (result: unknown) =>
  (result as { content: Array<{ text: string }> }).content.map(
    (block) => block.text,
  );

describe('Author MCP text mode', () => {
  it('drops only the exact structuredContent mirror', () => {
    const structuredContent = { id: 'doc-1', contentMd: 'Chương 1' };
    const mirror = structuredContentText(structuredContent);
    expect(
      withoutStructuredContentMirror({
        content: [
          { type: 'text', text: 'NovelOS operation completed.' },
          mirror,
        ],
        structuredContent,
      }),
    ).toEqual({
      content: [{ type: 'text', text: 'NovelOS operation completed.' }],
      structuredContent,
    });
    expect(
      withoutStructuredContentMirror({ content: [mirror], structuredContent }),
    ).toEqual({
      content: [
        { type: 'text', text: 'NovelOS result is in structuredContent.' },
      ],
      structuredContent,
    });
    const error = {
      isError: true,
      content: [{ type: 'text', text: '{"code":"VERSION_CONFLICT"}' }],
    };
    expect(withoutStructuredContentMirror(error)).toBe(error);
    expect(parseAuthorMcpTextMode('summary')).toBe('summary');
    expect(parseAuthorMcpTextMode(undefined)).toBe('json');
    expect(parseAuthorMcpTextMode('SUMMARY')).toBe('json');
  });

  it('keeps the JSON mirror by default and drops it with text=summary', async () => {
    const call = (client: Client) =>
      client.callTool({
        name: 'searchIdeas',
        arguments: { projectId: 'project', payload: { query: 'ý tưởng' } },
      });
    const json = await withClient({}, call);
    const summary = await withClient({ textMode: 'summary' }, call);

    expect(texts(json)).toHaveLength(2);
    expect(JSON.parse(texts(json)[1])).toEqual(json.structuredContent);
    expect(texts(summary)).toEqual([texts(json)[0]]);
    expect(summary.structuredContent).toEqual(json.structuredContent);
    expect(bytes(summary)).toBeLessThan(bytes(json) * 0.6);
  });

  it('applies to gateway runs in the core toolset', async () => {
    const result = await withClient(
      { toolset: 'core', textMode: 'summary' },
      (client) =>
        client.callTool({
          name: 'runReadCapability',
          arguments: {
            name: 'searchIdeas',
            arguments: { projectId: 'project', payload: { query: 'ý tưởng' } },
          },
        }),
    );
    expect(texts(result)).toHaveLength(1);
    expect(texts(result)[0]).not.toContain('"items"');
    expect(result.structuredContent).toMatchObject({
      items: expect.any(Array),
    });
  });
});
