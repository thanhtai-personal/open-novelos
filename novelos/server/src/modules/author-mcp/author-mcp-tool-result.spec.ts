import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { AuthorMcpService } from '@server/root/modules/author-mcp/author-mcp.service';
import {
  structuredContentText,
  withStructuredContentText,
} from '@server/root/modules/author-mcp/author-mcp-tool-result';

const OPERATION_MESSAGE =
  'NovelOS operation completed. Use the structured result only to complete the authorized task.';

type ToolResult = {
  content?: { type: string; text?: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
  _meta?: unknown;
};

function expectStructuredContentMirrored(result: ToolResult) {
  const content = result.content ?? [];
  const last = content[content.length - 1];
  expect(last?.type).toBe('text');
  expect(JSON.parse(last?.text ?? '')).toEqual(result.structuredContent);
}

describe('structuredContentText', () => {
  it('serializes small payloads verbatim', () => {
    const payload = { id: 'doc-1', versionId: 'v-2', items: [{ a: 1 }] };
    expect(structuredContentText(payload)).toEqual({
      type: 'text',
      text: JSON.stringify(payload),
    });
  });

  it('appends the JSON block after existing content without touching other fields', () => {
    const result = {
      content: [{ type: 'text' as const, text: OPERATION_MESSAGE }],
      structuredContent: { id: 'x' },
      _meta: { 'openai/outputTemplate': 'ui://widget' },
    };
    expect(withStructuredContentText(result)).toEqual({
      ...result,
      content: [
        { type: 'text', text: OPERATION_MESSAGE },
        { type: 'text', text: '{"id":"x"}' },
      ],
    });
  });

  it('truncates oversized payloads but keeps identifiers and pagination', () => {
    const payload = {
      documentId: 'doc-1',
      versionId: 'version-9',
      revision: 7,
      pagination: {
        page: 1,
        pageSize: 50,
        nextCursor: 'cursor-2',
        hasMore: true,
      },
      chapter: {
        id: 'chapter-4',
        contentMd: 'Lời văn "trích dẫn"\n'.repeat(4_000),
      },
      items: Array.from({ length: 2_000 }, (_, index) => ({
        id: `item-${index}`,
        summary: 'x'.repeat(60),
      })),
    };
    const limit = 20_000;
    const block = structuredContentText(payload, limit);
    expect(block.text.length).toBeLessThanOrEqual(limit);
    const parsed = JSON.parse(block.text) as {
      chapter: { contentMd: string };
      items: unknown[];
      _truncation: { notice: string; fields: unknown[] };
    };
    expect(parsed).toMatchObject({
      documentId: 'doc-1',
      versionId: 'version-9',
      revision: 7,
      pagination: payload.pagination,
      chapter: { id: 'chapter-4' },
    });
    expect(payload.chapter.contentMd.startsWith(parsed.chapter.contentMd)).toBe(
      true,
    );
    expect(parsed.items.length).toBeGreaterThan(0);
    expect(parsed.items.length).toBeLessThan(payload.items.length);
    expect(parsed._truncation).toMatchObject({
      truncated: true,
      originalChars: JSON.stringify(payload).length,
      limit,
      continuation: { pagination: payload.pagination },
    });
    expect(parsed._truncation.notice).toContain('Payload truncated');
    expect(parsed._truncation.fields).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'chapter.contentMd' }),
        expect.objectContaining({ path: 'items', originalItems: 2_000 }),
      ]),
    );
  });
});

describe('author MCP tool results mirror structuredContent in content', () => {
  const READ_TOOLS = [
    'getStoryProgress',
    'getActiveOutline',
    'listStoryChapters',
    'listPendingReviews',
    'getStoryEntity',
    'prepareOutlineContext',
  ];

  async function attach(user: Record<string, unknown> | null) {
    const operations = {
      run: jest.fn().mockImplementation((_user, input: { operation: string }) =>
        Promise.resolve({
          operation: input.operation,
          projectId: 'project-id',
          versionId: 'version-1',
          revision: 3,
          pagination: { page: 1, pageSize: 20, hasMore: false },
          items: [{ id: 'item-1', title: 'Chương 1' }],
        }),
      ),
    };
    const workspaces = {
      listCloudProjectsForUser: jest.fn().mockResolvedValue([
        {
          id: 'project-id',
          syncId: 'sync-id',
          ownerUserId: 'author-id',
          ownerDisplayName: 'Author',
          ownerEmail: 'author@example.com',
          slug: 'project',
          name: 'Project',
          status: 'ACTIVE',
          knowledgeVersion: 3,
          revision: 7,
          createdAt: '2026-09-24T00:00:00.000Z',
          updatedAt: '2026-09-24T01:00:00.000Z',
        },
      ]),
    };
    const server = new AuthorMcpService(
      { webBaseUrl: 'https://app.example.com' } as never,
      {} as never,
      operations as never,
      workspaces as never,
      {} as never,
    ).createServer(user as never, 'chatgpt-client');
    const client = new Client({ name: 'tool-result-test', version: '1.0.0' });
    const [clientTransport, serverTransport] =
      InMemoryTransport.createLinkedPair();
    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);
    return { client, server };
  }

  it('returns the operation message followed by the structuredContent JSON', async () => {
    const { client, server } = await attach({
      id: 'author-id',
      email: 'author@example.com',
      displayName: 'Author',
      role: 'editor',
      status: 'active',
      avatarUrl: null,
    });
    try {
      const names = (await client.listTools()).tools.map((tool) => tool.name);
      const searchTools = names.filter((name) => /^search/u.test(name));
      expect(searchTools.length).toBeGreaterThan(0);

      const calls: [string, Record<string, unknown>][] = [
        ['list_author_projects', {}],
        ['get_profile', {}],
        ...[...READ_TOOLS, ...searchTools].map(
          (name) =>
            [
              name,
              name === 'getStoryEntity'
                ? {
                    projectId: 'project-id',
                    pathParams: { entityId: 'entity-id' },
                  }
                : { projectId: 'project-id' },
            ] as [string, Record<string, unknown>],
        ),
      ];
      for (const [name, args] of calls) {
        expect(names).toContain(name);
        const result = (await client.callTool({
          name,
          arguments: args,
        })) as ToolResult;
        expect({ name, isError: result.isError ?? false }).toEqual({
          name,
          isError: false,
        });
        expectStructuredContentMirrored(result);
        if (name !== 'get_profile') {
          // The existing message is unchanged; only the JSON block is new.
          expect(result.content).toHaveLength(2);
          expect(result.content?.[0]).toEqual({
            type: 'text',
            text: OPERATION_MESSAGE,
          });
        }
      }
    } finally {
      await client.close();
      await server.close();
    }
  });

  it('keeps errors as isError with a readable message', async () => {
    const { client, server } = await attach(null);
    try {
      const result = (await client.callTool({
        name: 'getStoryProgress',
        arguments: { projectId: 'project-id' },
      })) as ToolResult;
      expect(result.isError).toBe(true);
      expect(result.structuredContent).toBeUndefined();
      expect(result.content?.[0]?.text).toContain('Authentication required');
    } finally {
      await client.close();
      await server.close();
    }
  });
});
