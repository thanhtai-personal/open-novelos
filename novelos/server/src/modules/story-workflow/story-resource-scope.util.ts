export type StoryResourceScope = 'GLOBAL' | 'AUTHOR' | 'PROJECT';
export type StoryResourceApiScope = 'NOVELOS' | 'AUTHOR' | 'PROJECT';

export function storyResourceApiScope(
  scope: StoryResourceScope,
): StoryResourceApiScope {
  return scope === 'GLOBAL' ? 'NOVELOS' : scope;
}

export function storyResourceVisibilityFilter(
  projectId: string,
  ownerUserId: string | null,
): string {
  const visible = [
    'and(project_id.is.null,owner_user_id.is.null)',
    `project_id.eq.${projectId}`,
  ];
  if (ownerUserId) {
    visible.splice(
      1,
      0,
      `and(project_id.is.null,owner_user_id.eq.${ownerUserId})`,
    );
  }
  return visible.join(',');
}

export function storyResourceScopePriority(scope: StoryResourceScope): number {
  if (scope === 'PROJECT') return 3;
  if (scope === 'AUTHOR') return 2;
  return 1;
}

export function storyResourceScopeBoost(scope: StoryResourceScope): number {
  if (scope === 'PROJECT') return 0.08;
  if (scope === 'AUTHOR') return 0.04;
  return 0;
}
