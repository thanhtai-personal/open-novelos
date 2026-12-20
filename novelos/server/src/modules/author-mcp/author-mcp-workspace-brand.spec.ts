import { AUTHOR_HUB_HTML } from '@server/root/modules/author-mcp/author-mcp-author-hub-ui';
import { CHAPTER_WORKSPACE_HTML } from '@server/root/modules/author-mcp/author-mcp-chapter-workspace';
import { OUTLINE_WORKSPACE_HTML } from '@server/root/modules/author-mcp/author-mcp-outline-workspace';
import { REVIEW_WORKSPACE_HTML } from '@server/root/modules/author-mcp/author-mcp-review-workspace';

describe('Author MCP workspace branding', () => {
  it.each([
    ['home', AUTHOR_HUB_HTML],
    ['outline', OUTLINE_WORKSPACE_HTML],
    ['chapters', CHAPTER_WORKSPACE_HTML],
    ['review', REVIEW_WORKSPACE_HTML],
  ])(
    'embeds the NovelOS logo in the self-contained %s document',
    (_name, html) => {
      expect(html).toContain('data:image/png;base64,');
      expect(html.match(/data:image\/png;base64,/gu)).toHaveLength(1);
      expect(html).not.toContain('src="/icons/novelos-mark.png"');
    },
  );
});
