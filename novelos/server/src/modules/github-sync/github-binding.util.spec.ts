import { assertGithubSyncNotDiverged } from '@server/root/modules/github-sync/github-binding.util';

const binding = {
  last_synced_commit_sha: 'a'.repeat(40),
  last_synced_knowledge_version: 4,
};

describe('GitHub sync base guard', () => {
  it('rejects when Cloud and GitHub both changed since the sync base', () => {
    expect(() =>
      assertGithubSyncNotDiverged(
        {
          binding: binding as never,
          project: { knowledgeVersion: 5 },
        },
        'b'.repeat(40),
      ),
    ).toThrow('GITHUB_SYNC_DIVERGED');
  });

  it('allows a one-sided change for explicit directional preview', () => {
    expect(() =>
      assertGithubSyncNotDiverged(
        {
          binding: binding as never,
          project: { knowledgeVersion: 4 },
        },
        'b'.repeat(40),
      ),
    ).not.toThrow();
  });
});
