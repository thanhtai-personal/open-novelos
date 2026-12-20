import { BadRequestException } from '@nestjs/common';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { AuthorMcpService } from '@server/root/modules/author-mcp/author-mcp.service';
import {
  parseAuthorMcpToolset,
  type AuthorMcpToolset,
} from '@server/root/modules/author-mcp/author-mcp-tool-tiers';

const author = {
  id: 'author-id',
  email: 'author@example.com',
  displayName: 'Author',
  role: 'editor',
  status: 'active',
  avatarUrl: null,
};

async function withClient<T>(
  toolset: AuthorMcpToolset,
  run: (client: Client, operations: { run: jest.Mock }) => Promise<T>,
) {
  const operations = { run: jest.fn().mockResolvedValue({ id: 'idea-1' }) };
  const service = new AuthorMcpService(
    { webBaseUrl: 'https://app.example.com' } as never,
    {} as never,
    operations as never,
    {} as never,
    {} as never,
  );
  const server = service.createServer(
    author as never,
    'claude-client',
    null,
    { toolset },
  );
  const client = new Client({ name: 'tier-client', version: '1.0.0' });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
  try {
    return await run(client, operations);
  } finally {
    await client.close();
    await server.close();
  }
}

const structured = (result: unknown) =>
  (result as { structuredContent: Record<string, unknown> }).structuredContent;
const errorBody = (result: unknown) =>
  JSON.parse(
    (result as { content: Array<{ text: string }> }).content[0].text,
  ) as Record<string, unknown>;

describe('Author MCP tool tiers', () => {
  it('defaults every unknown toolset value to full', () => {
    expect(parseAuthorMcpToolset('core')).toBe('core');
    for (const value of [undefined, '', 'CORE', ['core'], 'full'])
      expect(parseAuthorMcpToolset(value)).toBe('full');
  });

  it('lists core, permission, destructive and app-only tools plus the gateway in the core toolset', async () => {
    const names = await withClient('core', async (client) =>
      (await client.listTools()).tools.map((tool) => tool.name),
    );
    for (const name of [
      'getStoryProgress',
      'getOutlineTree',
      'prepareChapterWrite',
      'finalize_author_response',
      'approveReview',
      'softDeleteStoryRecord',
      'grant_author_action_permission',
      'get_chapter_workspace_data',
      'listCapabilities',
      'describeCapability',
      'runReadCapability',
      'runCapability',
    ])
      expect(names).toContain(name);
    for (const name of [
      'createIdea',
      'importStoryChapters',
      'createChapterDraft',
    ])
      expect(names).not.toContain(name);
  });

  it('keeps the full toolset unchanged by default', async () => {
    const names = await withClient('full', async (client) =>
      (await client.listTools()).tools.map((tool) => tool.name),
    );
    expect(names).toContain('createIdea');
    expect(names).toContain('createChapterDraft');
    expect(names).not.toContain('runCapability');
  });

  it('describes and runs a deferred tool through the same handler', async () => {
    await withClient('core', async (client, operations) => {
      const catalog = structured(
        await client.callTool({ name: 'listCapabilities', arguments: {} }),
      ) as { tools: Array<{ name: string; readOnly: boolean }> };
      expect(catalog.tools).toContainEqual(
        expect.objectContaining({ name: 'createIdea', readOnly: false }),
      );
      expect(catalog.tools).toContainEqual(
        expect.objectContaining({ name: 'searchIdeas', readOnly: true }),
      );

      const described = structured(
        await client.callTool({
          name: 'describeCapability',
          arguments: { name: 'createIdea' },
        }),
      ) as {
        runWith: string;
        inputSchema: { properties: Record<string, unknown> };
      };
      expect(described.runWith).toBe('runCapability');
      expect(Object.keys(described.inputSchema.properties)).toEqual(
        expect.arrayContaining(['projectId', 'payload', 'idempotencyKey']),
      );

      const result = await client.callTool({
        name: 'runCapability',
        arguments: {
          name: 'createIdea',
          arguments: {
            projectId: 'project',
            idempotencyKey: 'idea-1',
            payload: { title: 'Ý tưởng', summary: 'Tóm tắt' },
          },
        },
      });
      expect(structured(result)).toMatchObject({ id: 'idea-1' });
      expect(operations.run).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          operation: 'createIdea',
          projectId: 'project',
          idempotencyKey: 'idea-1',
        }),
      );
    });
  });

  it('refuses a write through the read-only gateway and reports invalid arguments', async () => {
    await withClient('core', async (client, operations) => {
      const wrongGateway = await client.callTool({
        name: 'runReadCapability',
        arguments: { name: 'createIdea', arguments: {} },
      });
      expect(wrongGateway.isError).toBe(true);
      expect(operations.run).not.toHaveBeenCalled();

      const invalid = await client.callTool({
        name: 'runCapability',
        arguments: { name: 'createIdea', arguments: { projectId: 'project' } },
      });
      expect(invalid.isError).toBe(true);
      expect(errorBody(invalid).code).toBe('INVALID_CAPABILITY_ARGUMENTS');
      expect(operations.run).not.toHaveBeenCalled();
    });
  });

  it('returns NovelOS error details from a deferred tool', async () => {
    await withClient('core', async (client, operations) => {
      operations.run.mockRejectedValue(
        new BadRequestException({
          code: 'AUTHOR_CONFIRMATION_REQUIRED',
          message: 'Not saved.',
          details: { issues: [] },
        }),
      );
      const result = await client.callTool({
        name: 'runCapability',
        arguments: {
          name: 'createIdea',
          arguments: { projectId: 'project', idempotencyKey: 'idea-2' },
        },
      });
      expect(result.isError).toBe(true);
      expect(errorBody(result)).toMatchObject({
        code: 'AUTHOR_CONFIRMATION_REQUIRED',
      });
    });
  });
});
