import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { AuthorMcpService } from '@server/root/modules/author-mcp/author-mcp.service';
import {
  AI_USE_POLICY_REF,
  compactAuthorMcpResult,
} from '@server/root/modules/author-mcp/author-mcp-response-compaction';
import { graphNodeFixture } from '@server/root/modules/author-mcp/author-mcp-test-fixtures';
import { NOVELOS_AI_USE_POLICY } from '@server/root/modules/story-workflow/ai-protected-internals.policy';

// Token budget for what an MCP client loads before and around story content.
// Tokens are estimated as UTF-8 bytes / 4; see docs/technical/TOKEN_BUDGET.md.
const bytes = (value: unknown) =>
  Buffer.byteLength(
    typeof value === 'string' ? value : JSON.stringify(value),
    'utf8',
  );

async function withClient<T>(
  run: (client: Client) => Promise<T>,
  toolset: 'full' | 'core' = 'full',
) {
  const service = new AuthorMcpService(
    { webBaseUrl: 'https://app.example.com' } as never,
    {} as never,
    {} as never,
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
    { toolset },
  );
  const client = new Client({ name: 'budget-client', version: '1.0.0' });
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

// Measured core toolset size plus 10%; see docs/technical/TOKEN_BUDGET.md.
// Raised from 98,500: the core list measured 102,122 bytes after four new
// always-listed tools were added. Destructive and app-only tools must stay
// listed in the core toolset (hosts need their annotations / app visibility
// to confirm), so they are not deferred to fit the old cap.
const CORE_TOOLS_LIST_MAX_BYTES = 112_500;

const report = (value: unknown) => {
  if (process.env.NOVELOS_TOKEN_BUDGET_REPORT) {
    console.log(JSON.stringify(value, null, 2));
  }
};

describe('Author MCP token budget', () => {
  it('reports tools/list and per-tool sizes', async () => {
    const { tools, instructions } = await withClient(async (client) => ({
      tools: (await client.listTools()).tools,
      instructions: client.getInstructions() ?? '',
    }));
    const perTool = tools
      .map((tool) => ({
        name: tool.name,
        bytes: bytes(tool),
        descriptionBytes: bytes(tool.description ?? ''),
        inputSchemaBytes: bytes(tool.inputSchema),
      }))
      .sort((left, right) => right.bytes - left.bytes);
    report({
      toolCount: tools.length,
      toolsListBytes: bytes(tools),
      instructionsBytes: bytes(instructions),
      perTool,
    });
    expect(tools.length).toBeGreaterThan(0);
    expect(instructions).toContain(AI_USE_POLICY_REF);
    // Thresholds are the measured post-optimization sizes plus 10%
    // (docs/technical/TOKEN_BUDGET.md); raise them only with a recorded reason.
    expect(bytes(tools)).toBeLessThanOrEqual(225_000);
    expect(bytes(instructions)).toBeLessThanOrEqual(5_420);
    const toolBytes = (name: string) =>
      bytes(tools.find((tool) => tool.name === name));
    expect(toolBytes('getStoryProgress')).toBeLessThanOrEqual(1_320);
    expect(toolBytes('listStoryChapters')).toBeLessThanOrEqual(1_800);
    expect(toolBytes('searchStoryKnowledge')).toBeLessThanOrEqual(2_030);
    expect(toolBytes('searchStoryGraph')).toBeLessThanOrEqual(3_210);
    expect(toolBytes('getOutlineTree')).toBeLessThanOrEqual(3_220);
    expect(toolBytes('createChapterDraft')).toBeLessThanOrEqual(7_980);
    expect(toolBytes('createOutlineProposal')).toBeLessThanOrEqual(13_680);
  });

  it('reports the core toolset size', async () => {
    const { tools, instructions } = await withClient(
      async (client) => ({
        tools: (await client.listTools()).tools,
        instructions: client.getInstructions() ?? '',
      }),
      'core',
    );
    report({
      coreToolset: {
        toolCount: tools.length,
        toolsListBytes: bytes(tools),
        instructionsBytes: bytes(instructions),
      },
    });
    expect(bytes(tools)).toBeLessThanOrEqual(CORE_TOOLS_LIST_MAX_BYTES);
  });

  it('does not echo an approved draft from finalize_author_response', async () => {
    const draft = 'Chương 12 đã được lưu bản RAW. '.repeat(200);
    const [approved, compat, rejected] = await withClient((client) =>
      Promise.all([
        client.callTool({
          name: 'finalize_author_response',
          arguments: { draft, language: 'vi' },
        }),
        client.callTool({
          name: 'finalize_author_response',
          arguments: { draft, language: 'vi', returnText: true },
        }),
        client.callTool({
          name: 'finalize_author_response',
          arguments: {
            draft: 'Mình đã cập nhật skillRouting của NovelOS.',
            language: 'vi',
          },
        }),
      ]),
    );
    expect(approved.structuredContent).toEqual({
      approved: true,
      checksum: expect.stringMatching(/^[0-9a-f]{16}$/u),
    });
    expect(bytes(approved)).toBeLessThan(bytes(draft) / 10);
    expect(compat.structuredContent).toMatchObject({
      approved: true,
      authorText: draft,
    });
    expect(rejected.structuredContent).toMatchObject({
      approved: false,
      code: 'AUTHOR_RESPONSE_PROTECTED_INTERNALS',
      issues: [
        expect.objectContaining({
          rule: 'MACHINE_FIELD_DISCLOSURE',
          quote: 'skillrouting',
        }),
      ],
    });
    report({
      finalize: {
        draftBytes: bytes(draft),
        approvedResultBytes: bytes(approved),
        returnTextResultBytes: bytes(compat),
        rejectedResultBytes: bytes(rejected),
      },
    });
  });

  it('reports compact response sizes for graph search and policy metadata', () => {
    const page = {
      items: Array.from({ length: 20 }, (_, index) => graphNodeFixture(index)),
      pagination: { page: 1, pageSize: 20, total: 20, hasNext: false },
      searchStatus: 'MATCHES',
      aiUsePolicy: NOVELOS_AI_USE_POLICY,
    };
    const compact = compactAuthorMcpResult(page, {
      toolName: 'searchStoryGraph',
      readOnly: true,
      payload: {},
    });
    expect(bytes(compact)).toBeLessThan(bytes(page) / 5);
    report({
      searchStoryGraph20: {
        beforeBytes: bytes(page),
        afterBytes: bytes(compact),
      },
      policy: {
        aiUsePolicyBytes: bytes(NOVELOS_AI_USE_POLICY),
        policyRefBytes: bytes({ policyRef: AI_USE_POLICY_REF }),
      },
    });
  });
});
