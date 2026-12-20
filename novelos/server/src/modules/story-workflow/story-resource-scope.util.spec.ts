import {
  storyResourceApiScope,
  storyResourceScopeBoost,
  storyResourceScopePriority,
  storyResourceVisibilityFilter,
} from '@server/root/modules/story-workflow/story-resource-scope.util';

describe('story resource three-level scope', () => {
  it('presents the internal GLOBAL tier as NovelOS at API boundaries', () => {
    expect(storyResourceApiScope('GLOBAL')).toBe('NOVELOS');
    expect(storyResourceApiScope('AUTHOR')).toBe('AUTHOR');
    expect(storyResourceApiScope('PROJECT')).toBe('PROJECT');
  });

  it('lets an owned project see global, its author resources, and its own project resources', () => {
    expect(storyResourceVisibilityFilter('project-1', 'author-1')).toBe(
      'and(project_id.is.null,owner_user_id.is.null),and(project_id.is.null,owner_user_id.eq.author-1),project_id.eq.project-1',
    );
  });

  it('does not expose author resources to ownerless projects', () => {
    const filter = storyResourceVisibilityFilter('project-1', null);
    expect(filter).toBe(
      'and(project_id.is.null,owner_user_id.is.null),project_id.eq.project-1',
    );
    expect(filter).not.toContain('owner_user_id.eq.');
  });

  it('orders specificity as project then author then global', () => {
    expect(storyResourceScopePriority('PROJECT')).toBeGreaterThan(
      storyResourceScopePriority('AUTHOR'),
    );
    expect(storyResourceScopePriority('AUTHOR')).toBeGreaterThan(
      storyResourceScopePriority('GLOBAL'),
    );
    expect(storyResourceScopeBoost('PROJECT')).toBeGreaterThan(
      storyResourceScopeBoost('AUTHOR'),
    );
    expect(storyResourceScopeBoost('AUTHOR')).toBeGreaterThan(
      storyResourceScopeBoost('GLOBAL'),
    );
  });
});
