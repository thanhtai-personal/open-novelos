import { GithubApiClientService } from '@server/root/modules/github-sync/github-api-client.service';
import { GithubApiError } from '@server/root/modules/github-sync/github-api.error';

const oldHead = 'a'.repeat(40);
const newHead = 'b'.repeat(40);

describe('GithubApiClientService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('creates one Git commit and guarded non-force ref update for a file batch', async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    const responses = [
      { object: { sha: oldHead } },
      { tree: { sha: 'tree-old' } },
      { sha: 'blob-new' },
      { sha: 'tree-new' },
      { sha: newHead },
      { object: { sha: newHead } },
    ];
    jest.spyOn(global, 'fetch').mockImplementation((input, init) => {
      requests.push({
        url:
          typeof input === 'string'
            ? input
            : input instanceof URL
              ? input.toString()
              : input.url,
        init,
      });
      return Promise.resolve(
        new Response(JSON.stringify(responses.shift()), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    });
    const service = new GithubApiClientService({
      githubApiBaseUrl: 'https://api.github.test',
      githubApiVersion: '2026-03-10',
    } as never);

    await expect(
      service.createCommit({
        token: 'secret-token',
        owner: 'author',
        repo: 'story',
        branch: 'main',
        expectedHeadSha: oldHead,
        files: new Map([['canon/world.md', '# World\n']]),
        deletePaths: ['canon/old.md'],
        message: 'NovelOS sync',
      }),
    ).resolves.toBe(newHead);

    expect(
      requests.filter(
        ({ url, init }) =>
          url.endsWith('/git/commits') && init?.method === 'POST',
      ),
    ).toHaveLength(1);
    const refUpdate = requests.find(
      ({ url, init }) =>
        url.endsWith('/git/refs/heads/main') && init?.method === 'PATCH',
    );
    expect(JSON.parse(bodyText(refUpdate?.init?.body))).toEqual({
      sha: newHead,
      force: false,
    });
    expect(
      requests.map(({ init }) => bodyText(init?.body)).join(''),
    ).not.toContain('secret-token');
  });

  it('rejects a changed branch head before creating blobs or commits', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ object: { sha: newHead } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const service = new GithubApiClientService({
      githubApiBaseUrl: 'https://api.github.test',
      githubApiVersion: '2026-03-10',
    } as never);

    await expect(
      service.createCommit({
        token: 'secret-token',
        owner: 'author',
        repo: 'story',
        branch: 'main',
        expectedHeadSha: oldHead,
        files: new Map([['canon/world.md', '# World\n']]),
        deletePaths: [],
        message: 'NovelOS sync',
      }),
    ).rejects.toEqual(
      expect.objectContaining<Partial<GithubApiError>>({
        code: 'GITHUB_HEAD_CHANGED',
        status: 409,
      }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects a malformed repository response', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ id: 7, name: 'story' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const service = new GithubApiClientService({
      githubApiBaseUrl: 'https://api.github.test',
      githubApiVersion: '2026-03-10',
    } as never);

    await expect(service.getRepository('secret-token', 7)).rejects.toEqual(
      expect.objectContaining<Partial<GithubApiError>>({
        code: 'GITHUB_REPOSITORY_INVALID',
        status: 502,
      }),
    );
  });

  it('paginates the author repository list instead of truncating at 100', async () => {
    const repository = (id: number) => ({
      id,
      name: `story-${id}`,
      full_name: `author/story-${id}`,
      owner: { login: 'author' },
      private: true,
      default_branch: 'main',
      permissions: { push: true },
    });
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockImplementationOnce(() =>
        githubResponse(
          Array.from({ length: 100 }, (_, index) => repository(index + 1)),
        ),
      )
      .mockImplementationOnce(() => githubResponse([repository(101)]));
    const service = new GithubApiClientService({
      githubApiBaseUrl: 'https://api.github.test',
      githubApiVersion: '2026-03-10',
    } as never);

    await expect(
      service.listRepositories('secret-token'),
    ).resolves.toHaveLength(101);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const secondInput = fetchMock.mock.calls[1]?.[0];
    const secondUrl =
      typeof secondInput === 'string'
        ? secondInput
        : secondInput instanceof URL
          ? secondInput.toString()
          : (secondInput?.url ?? '');
    expect(secondUrl).toContain('page=2');
  });

  it('stops before creating a tree when GitHub omits a blob SHA', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockImplementationOnce(() =>
        githubResponse({ object: { sha: oldHead } }),
      )
      .mockImplementationOnce(() =>
        githubResponse({ tree: { sha: 'tree-old' } }),
      )
      .mockImplementationOnce(() => githubResponse({}));
    const service = new GithubApiClientService({
      githubApiBaseUrl: 'https://api.github.test',
      githubApiVersion: '2026-03-10',
    } as never);

    await expect(
      service.createCommit({
        token: 'secret-token',
        owner: 'author',
        repo: 'story',
        branch: 'main',
        expectedHeadSha: oldHead,
        files: new Map([['canon/world.md', '# World\n']]),
        deletePaths: [],
        message: 'NovelOS sync',
      }),
    ).rejects.toEqual(
      expect.objectContaining<Partial<GithubApiError>>({
        code: 'GITHUB_BLOB_INVALID',
        status: 502,
      }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('stops before creating a commit when GitHub omits the new tree SHA', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockImplementationOnce(() =>
        githubResponse({ object: { sha: oldHead } }),
      )
      .mockImplementationOnce(() =>
        githubResponse({ tree: { sha: 'tree-old' } }),
      )
      .mockImplementationOnce(() => githubResponse({ sha: 'blob-new' }))
      .mockImplementationOnce(() => githubResponse({}));
    const service = new GithubApiClientService({
      githubApiBaseUrl: 'https://api.github.test',
      githubApiVersion: '2026-03-10',
    } as never);

    await expect(
      service.createCommit({
        token: 'secret-token',
        owner: 'author',
        repo: 'story',
        branch: 'main',
        expectedHeadSha: oldHead,
        files: new Map([['canon/world.md', '# World\n']]),
        deletePaths: [],
        message: 'NovelOS sync',
      }),
    ).rejects.toEqual(
      expect.objectContaining<Partial<GithubApiError>>({
        code: 'GITHUB_TREE_INVALID',
        status: 502,
      }),
    );
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});

function githubResponse(value: unknown): Promise<Response> {
  return Promise.resolve(
    new Response(JSON.stringify(value), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

function bodyText(body: BodyInit | null | undefined): string {
  return typeof body === 'string' ? body : '';
}
