import { HttpException } from '@nestjs/common';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

// The MCP SDK turns a thrown error into its message only, which drops the
// code, invalid fields and next step that NovelOS errors carry. Return them
// as a tool error result instead.
export function authorMcpToolErrorResult(error: unknown) {
  if (!(error instanceof HttpException)) return null;
  const response = error.getResponse();
  const body =
    response && typeof response === 'object' && !Array.isArray(response)
      ? (response as Record<string, unknown>)
      : {};
  const payload = {
    code: typeof body.code === 'string' ? body.code : 'NOVELOS_REQUEST_FAILED',
    message: typeof body.message === 'string' ? body.message : error.message,
    ...(body.details && typeof body.details === 'object'
      ? { details: body.details }
      : {}),
  };
  return {
    isError: true,
    content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
  };
}

export function withAuthorMcpToolErrors(server: McpServer): McpServer {
  const register = server.registerTool.bind(server);
  server.registerTool = ((
    name: string,
    config: unknown,
    callback: (...args: unknown[]) => unknown,
  ) =>
    register(
      name,
      config as never,
      (async (...args: unknown[]) => {
        try {
          return await callback(...args);
        } catch (error) {
          const result = authorMcpToolErrorResult(error);
          if (result) return result;
          throw error;
        }
      }) as never,
    )) as typeof server.registerTool;
  return server;
}
