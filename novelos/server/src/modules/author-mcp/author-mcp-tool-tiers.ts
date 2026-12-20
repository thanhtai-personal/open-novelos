import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod/v4';

// Tool tiers. The transport is stateless (a new server per HTTP request), so
// tools cannot be enabled later with tools/list_changed. In the opt-in
// `core` toolset, deferred tools are not listed; they stay reachable through
// gateway tools that run the same registered handler, so every server check
// still applies. Permission and destructive tools are never deferred: hosts
// must see their own annotations to ask for confirmation.

export type AuthorMcpToolset = 'full' | 'core';

export function parseAuthorMcpToolset(value: unknown): AuthorMcpToolset {
  return value === 'core' ? 'core' : 'full';
}

// Listed in the core toolset besides permission, destructive and app-only tools.
const CORE_TOOLS = new Set([
  'get_profile',
  'list_author_projects',
  'show_author_hub',
  'finalize_author_response',
  'guide',
  'getStoryProgress',
  'getOutlineTree',
  'getActiveOutline',
  'getStoryDocument',
  'listStoryChapters',
  'searchStoryKnowledge',
  'searchStorySkills',
  'getStorySkill',
  'prepareStoryContext',
  'prepareChapterWrite',
  'prepareOutlineContext',
  'listPendingReviews',
  'getPendingReview',
]);

type ToolConfig = {
  title?: string;
  description?: string;
  inputSchema?: Record<string, z.ZodType>;
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean };
  _meta?: Record<string, unknown>;
};

type DeferredTool = {
  config: ToolConfig;
  callback: (...args: unknown[]) => unknown;
};

function isAlwaysListed(name: string, config: ToolConfig): boolean {
  if (CORE_TOOLS.has(name)) return true;
  if (config.annotations?.destructiveHint === true) return true;
  const ui = config._meta?.ui as { visibility?: string[] } | undefined;
  return Boolean(ui?.visibility?.includes('app'));
}

export function withAuthorMcpToolTiers(
  server: McpServer,
  toolset: AuthorMcpToolset,
) {
  const deferred = new Map<string, DeferredTool>();
  const register = server.registerTool.bind(server);
  if (toolset === 'core') {
    server.registerTool = ((
      name: string,
      config: ToolConfig,
      callback: (...args: unknown[]) => unknown,
    ) => {
      if (isAlwaysListed(name, config))
        return register(name, config as never, callback as never);
      deferred.set(name, { config, callback });
      return undefined;
    }) as unknown as typeof server.registerTool;
  }
  return {
    // Registers the gateway tools; call after every other tool is registered.
    finish(guard: (run: () => Promise<unknown>) => Promise<unknown>) {
      if (toolset !== 'core') return;
      registerGatewayTools(register, deferred, guard);
    },
  };
}

function registerGatewayTools(
  register: McpServer['registerTool'],
  deferred: Map<string, DeferredTool>,
  guard: (run: () => Promise<unknown>) => Promise<unknown>,
) {
  const readOnly = (tool: DeferredTool) =>
    tool.config.annotations?.readOnlyHint === true;
  const catalog = () =>
    [...deferred.entries()].map(([name, tool]) => ({
      name,
      title: tool.config.title ?? name,
      readOnly: readOnly(tool),
      summary: firstSentence(tool.config.description ?? ''),
    }));
  const text = (value: unknown) => ({
    content: [{ type: 'text' as const, text: JSON.stringify(value) }],
    structuredContent: value as Record<string, unknown>,
  });
  const lookup = (name: string) => {
    const tool = deferred.get(name);
    if (!tool)
      throw new Error(
        `Unknown deferred tool ${name}; call listCapabilities for valid names.`,
      );
    return tool;
  };
  const run = async (
    name: string,
    args: Record<string, unknown> | undefined,
    extra: unknown,
    wantReadOnly: boolean,
  ) => {
    const tool = lookup(name);
    if (readOnly(tool) !== wantReadOnly)
      throw new Error(
        `${name} is ${readOnly(tool) ? 'read-only; use runReadCapability' : 'a write; use runCapability'}.`,
      );
    const parsed = z
      .object(tool.config.inputSchema ?? {})
      .safeParse(args ?? {});
    if (!parsed.success)
      return {
        isError: true,
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({
              code: 'INVALID_CAPABILITY_ARGUMENTS',
              message: `Arguments do not match ${name}; call describeCapability for its input schema.`,
              details: { issues: parsed.error.issues },
            }),
          },
        ],
      };
    return guard(async () => await tool.callback(parsed.data, extra));
  };

  register(
    'listCapabilities',
    {
      title: 'List deferred NovelOS tools',
      description:
        'List NovelOS tools that are not loaded by default (import, GitHub sync, ideas, motifs, project skills, canon/entity proposals, chapter and outline writes, world state and character projections). Read-only.',
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    () => text({ tools: catalog() }),
  );
  register(
    'describeCapability',
    {
      title: 'Describe a deferred NovelOS tool',
      description:
        'Return the full description and JSON input schema of one deferred tool before calling it. Read-only.',
      inputSchema: { name: z.string().min(1).max(80) },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    ({ name }: { name: string }) => {
      const tool = lookup(name);
      return text({
        name,
        title: tool.config.title ?? name,
        description: tool.config.description ?? '',
        readOnly: readOnly(tool),
        runWith: readOnly(tool) ? 'runReadCapability' : 'runCapability',
        inputSchema: z.toJSONSchema(z.object(tool.config.inputSchema ?? {})),
      });
    },
  );
  const gatewayInput = {
    name: z.string().min(1).max(80),
    arguments: z.record(z.string(), z.unknown()).optional(),
  };
  register(
    'runReadCapability',
    {
      title: 'Run a deferred read-only NovelOS tool',
      description:
        'Run one deferred read-only tool by name with arguments matching describeCapability. Read-only.',
      inputSchema: gatewayInput,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    (
      input: { name: string; arguments?: Record<string, unknown> },
      extra: unknown,
    ) => run(input.name, input.arguments, extra, true) as never,
  );
  register(
    'runCapability',
    {
      title: 'Run a deferred NovelOS write tool',
      description:
        'Run one deferred write tool by name with arguments matching describeCapability. The same NovelOS version, permission and rule checks apply as for the tool itself.',
      inputSchema: gatewayInput,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    (
      input: { name: string; arguments?: Record<string, unknown> },
      extra: unknown,
    ) => run(input.name, input.arguments, extra, false) as never,
  );
}

function firstSentence(description: string): string {
  const end = description.search(/\.\s/u);
  return (end > 0 ? description.slice(0, end + 1) : description).slice(0, 200);
}
