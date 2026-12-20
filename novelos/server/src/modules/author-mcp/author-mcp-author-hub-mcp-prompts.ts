import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import * as z from 'zod/v4';
import { AUTHOR_HUB_ACTIONS } from '@server/root/modules/author-mcp/author-mcp-author-hub-prompts';

/**
 * Author Hub actions exposed as standard MCP prompts, for hosts that list
 * prompts instead of rendering MCP Apps UI (Claude Code shows them as
 * /mcp__<server>__<id> slash commands; claude.ai/desktop in the connector
 * prompt menu). Same prompt text and IDs as the Hub buttons.
 */
const promptArgs = {
  project: z
    .string()
    .max(160)
    .optional()
    .describe(
      'Tên hoặc projectId của dự án NovelOS. Bỏ trống nếu chỉ có một dự án.',
    ),
  note: z
    .string()
    .max(4000)
    .optional()
    .describe(
      'Chỉ đạo thêm của tác giả, ví dụ số chương, nhân vật cần chú ý hoặc bước muốn bỏ qua.',
    ),
};

function projectPreamble(project: string | undefined): string {
  const value = project?.trim();
  if (!value) {
    return 'Xác minh dự án bằng `list_author_projects`; nếu tác giả có nhiều dự án và chưa chọn, chỉ hỏi chọn dự án.';
  }
  return `Tác giả chọn dự án "${value}" (tên hoặc projectId). Xác minh bằng \`list_author_projects\` và dùng đúng dự án này; không suy đoán dự án khác từ cuộc trò chuyện.`;
}

function userMessage(text: string) {
  return {
    messages: [
      { role: 'user' as const, content: { type: 'text' as const, text } },
    ],
  };
}

export function registerAuthorHubMcpPrompts(server: McpServer): void {
  server.registerPrompt(
    'author-hub',
    {
      title: 'NovelOS — Mở Author Hub',
      description:
        'Mở bảng điều khiển NovelOS Author Hub (cần client hỗ trợ giao diện MCP Apps).',
    },
    () =>
      userMessage(
        'Mở NovelOS Author Hub bằng `show_author_hub`. Nếu client không hiển thị được giao diện, liệt kê ngắn các tác vụ NovelOS có sẵn trong menu prompt để tác giả chọn.',
      ),
  );

  for (const action of AUTHOR_HUB_ACTIONS) {
    server.registerPrompt(
      action.id,
      {
        title: `NovelOS — ${action.label}`,
        description: action.description,
        argsSchema: promptArgs,
      },
      ({ project, note }) => {
        const direction = note?.trim();
        return userMessage(
          [
            projectPreamble(project),
            action.prompt,
            direction ? `## Chỉ đạo thêm của tác giả\n${direction}` : null,
          ]
            .filter(Boolean)
            .join('\n\n'),
        );
      },
    );
  }
}
