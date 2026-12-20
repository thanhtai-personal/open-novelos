export const AUTHOR_WORKSPACE_RESOURCE_URIS = {
  // UI resources are cache keys in ChatGPT. Keep the version in the URI and
  // advance it whenever the embedded document/runtime changes so a failed
  // cached render can be recovered by reopening the tool.
  home: 'ui://novelos/author-hub-v23.html',
  outline: 'ui://novelos/outline-workspace-v3.html',
  chapters: 'ui://novelos/chapter-workspace-v3.html',
  review: 'ui://novelos/review-workspace-v3.html',
} as const;

export const AUTHOR_WORKSPACE_LAUNCH_CONTRACTS = {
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
} as const;

export type AuthorFocusedWorkspaceId =
  keyof typeof AUTHOR_WORKSPACE_LAUNCH_CONTRACTS;

export function buildAuthorWorkspaceLaunchPrompt(params: {
  workspace: AuthorFocusedWorkspaceId;
  projectId: string;
  targetId?: string;
}): string {
  const contract = AUTHOR_WORKSPACE_LAUNCH_CONTRACTS[params.workspace];
  const selection = params.targetId
    ? `, ${contract.selectedInput} ${params.targetId}`
    : '';

  return `Gọi ${contract.toolName} cho projectId ${params.projectId}${selection}.`;
}
