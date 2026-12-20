import {
  AUTHOR_WORKSPACE_LAUNCH_CONTRACTS,
  AUTHOR_WORKSPACE_RESOURCE_URIS,
  buildAuthorWorkspaceLaunchPrompt,
} from '@server/root/modules/author-mcp/author-mcp-workspace-contracts';

describe('Author MCP workspace contracts', () => {
  it('keeps every public surface on its stable resource URI', () => {
    expect(AUTHOR_WORKSPACE_RESOURCE_URIS).toEqual({
      home: 'ui://novelos/author-hub-v23.html',
      outline: 'ui://novelos/outline-workspace-v3.html',
      chapters: 'ui://novelos/chapter-workspace-v3.html',
      review: 'ui://novelos/review-workspace-v3.html',
    });
  });

  it('maps each focused workspace to its exact render tool and selected input', () => {
    expect(AUTHOR_WORKSPACE_LAUNCH_CONTRACTS).toEqual({
      outline: {
        toolName: 'show_outline_workspace',
        selectedInput: 'selectedStableId',
      },
      chapters: {
        toolName: 'show_chapter_workspace',
        selectedInput: 'selectedChapterId',
      },
      review: {
        toolName: 'show_review_workspace',
        selectedInput: 'selectedReviewId',
      },
    });
  });

  it.each([
    ['outline', 'node-7', 'show_outline_workspace', 'selectedStableId'],
    ['chapters', 'chapter-12', 'show_chapter_workspace', 'selectedChapterId'],
    ['review', 'review-3', 'show_review_workspace', 'selectedReviewId'],
  ] as const)(
    'builds an exact %s launch prompt without a generic target field',
    (workspace, targetId, toolName, selectedInput) => {
      const prompt = buildAuthorWorkspaceLaunchPrompt({
        workspace,
        projectId: 'project-1',
        targetId,
      });

      expect(prompt).toContain(`Gọi ${toolName}`);
      expect(prompt).toContain('projectId project-1');
      expect(prompt).toContain(`${selectedInput} ${targetId}`);
      expect(prompt).not.toContain('chọn targetId');
    },
  );
});
