import { CHAPTER_WORKSPACE_RUNTIME } from '@server/root/modules/author-mcp/author-mcp-chapter-workspace-runtime';
import { OUTLINE_WORKSPACE_RUNTIME } from '@server/root/modules/author-mcp/author-mcp-outline-workspace-runtime';
import { REVIEW_WORKSPACE_RUNTIME } from '@server/root/modules/author-mcp/author-mcp-review-workspace-runtime';
import {
  AUTHOR_MCP_SURFACES,
  buildAuthorSurfaceSelectionInstruction,
} from '@server/root/modules/author-mcp/author-mcp-surface-catalog';

describe('Only Author Hub is exposed as a visual surface', () => {
  it('launches the prompt Hub once on first NovelOS use while creative work remains direct', () => {
    const home = AUTHOR_MCP_SURFACES.find((surface) => surface.id === 'home');
    expect(home?.bestFor).toEqual([
      'the first NovelOS task in a conversation',
      'explicit requests to reopen the Author Hub',
      'explicit requests to display standardized author prompts',
    ]);
    expect(home?.displayMode).toBe('fullscreen');
    expect(AUTHOR_MCP_SURFACES).toHaveLength(1);

    const instructions = buildAuthorSurfaceSelectionInstruction();
    expect(instructions).toContain(
      'call show_author_hub once on the first NovelOS task',
    );
    expect(instructions).toContain(
      'If the Author Hub has already been rendered in this conversation, reuse it',
    );
    expect(instructions).not.toContain(
      'Do not call show_author_hub automatically',
    );
    expect(instructions).not.toContain(
      'Call show_author_hub only when the author explicitly asks',
    );
    expect(instructions).toContain(
      'then continue the requested task using direct NovelOS tools',
    );
    expect(instructions).toContain(
      'There are no separate chapter, outline, or review panels',
    );
  });

  it.each([
    ['outline', OUTLINE_WORKSPACE_RUNTIME, 'get_outline_workspace_data'],
    ['chapters', CHAPTER_WORKSPACE_RUNTIME, 'get_chapter_workspace_data'],
    ['review', REVIEW_WORKSPACE_RUNTIME, 'get_review_workspace_data'],
  ])(
    '%s works directly with projectId without first opening Home',
    (_, runtime, dataTool) => {
      expect(runtime).toContain(`ws.callTool('${dataTool}'`);
      expect(runtime).toContain('projectId');
      expect(runtime).not.toContain('authorHubVisible: true');
      expect(runtime).not.toContain('Mở không gian này từ Author Hub');
      expect(runtime).not.toContain('Mở workspace từ Author Home');
      expect(runtime).not.toContain('Mở Review từ Author Hub');
    },
  );

  it('returns to chat from Review without repeatedly launching Home', () => {
    expect(REVIEW_WORKSPACE_RUNTIME).not.toContain(
      'Mở Author Hub cho projectId',
    );
    expect(REVIEW_WORKSPACE_RUNTIME).toContain(
      'Tiếp tục công việc dự án NovelOS projectId',
    );
  });
});
