import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { GithubSyncDataAccess } from '@server/root/modules/github-sync/github-sync.data-access';

describe('GithubSyncDataAccess', () => {
  it('does not create a second OAuth state when cleanup fails', async () => {
    const insert = jest.fn();
    const client = {
      from: jest
        .fn()
        .mockReturnValueOnce({
          delete: () => ({
            eq: () =>
              Promise.resolve({
                data: null,
                error: { message: 'cleanup failed' },
              }),
          }),
        })
        .mockReturnValueOnce({ insert }),
    };
    const data = new GithubSyncDataAccess({
      createServiceRoleClient: () => client,
    } as never);

    await expect(
      data.createOAuthState({
        stateHash: 'a'.repeat(64),
        userId: 'author-id',
        redirectPath: '/settings/github-mcp',
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(insert).not.toHaveBeenCalled();
  });

  it('reports an already-linked GitHub account as a conflict', async () => {
    const upsert = jest.fn().mockResolvedValue({
      error: {
        code: '23505',
        message:
          'duplicate key value violates unique constraint "idx_author_github_connections_identity"',
      },
    });
    const data = new GithubSyncDataAccess({
      createServiceRoleClient: () => ({ from: () => ({ upsert }) }),
    } as never);

    try {
      await data.saveConnection({
        userId: 'another-author',
        githubUserId: 42,
        githubLogin: 'author',
        access: {
          ciphertext: 'ciphertext',
          nonce: 'nonce',
          authTag: 'tag',
          keyVersion: 1,
        },
        refresh: null,
        accessTokenExpiresAt: null,
        refreshTokenExpiresAt: null,
        scopes: [],
      });
      throw new Error('Expected a GitHub account conflict');
    } catch (error) {
      expect(error).toBeInstanceOf(ConflictException);
      expect((error as ConflictException).getStatus()).toBe(409);
      expect((error as ConflictException).getResponse()).toMatchObject({
        code: 'GITHUB_ACCOUNT_ALREADY_CONNECTED',
        message: expect.stringContaining('NovelOS khác'),
      });
    }
  });

  it('keeps unrelated storage errors as service unavailable', async () => {
    const data = new GithubSyncDataAccess({
      createServiceRoleClient: () => ({
        from: () => ({
          upsert: jest.fn().mockResolvedValue({
            error: {
              code: '23505',
              message:
                'duplicate key value violates unique constraint "other_index"',
            },
          }),
        }),
      }),
    } as never);

    await expect(
      data.saveConnection({
        userId: 'another-author',
        githubUserId: 42,
        githubLogin: 'author',
        access: {
          ciphertext: 'ciphertext',
          nonce: 'nonce',
          authTag: 'tag',
          keyVersion: 1,
        },
        refresh: null,
        accessTokenExpiresAt: null,
        refreshTokenExpiresAt: null,
        scopes: [],
      }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('rejects a sync-base update when the project binding changed', async () => {
    const query = {
      update: jest.fn(),
      eq: jest.fn(),
      select: jest.fn(),
      maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null }),
    };
    query.update.mockReturnValue(query);
    query.eq.mockReturnValue(query);
    query.select.mockReturnValue(query);
    const data = new GithubSyncDataAccess({
      createServiceRoleClient: () => ({ from: () => query }),
    } as never);

    await expect(
      data.updateSyncBase({
        userId: 'author-id',
        projectId: 'project-id',
        repositoryId: 7,
        branch: 'main',
        rootPath: 'stories/demo',
        commitSha: 'a'.repeat(40),
        knowledgeVersion: 8,
        manifest: {},
        mode: 'DIRECT',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(query.eq).toHaveBeenCalledWith('repository_id', 7);
    expect(query.eq).toHaveBeenCalledWith('branch', 'main');
    expect(query.eq).toHaveBeenCalledWith('root_path', 'stories/demo');
  });
});
