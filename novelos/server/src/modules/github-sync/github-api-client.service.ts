import {
  BadGatewayException,
  BadRequestException,
  Injectable,
} from '@nestjs/common';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import {
  githubNumberField as numberField,
  githubObjectField as objectField,
  githubSegment as segment,
  githubStringField as stringField,
  mapGithubRepository as mapRepository,
  type GithubRepository,
} from '@server/root/modules/github-sync/github-api-response.util';
import { GithubApiError } from '@server/root/modules/github-sync/github-api.error';

export type { GithubRepository } from '@server/root/modules/github-sync/github-api-response.util';

export type GithubOAuthToken = {
  accessToken: string;
  refreshToken: string | null;
  accessTokenExpiresIn: number | null;
  refreshTokenExpiresIn: number | null;
  scopes: string[];
};

type GithubTreeItem = {
  path: string;
  mode: string;
  type: 'blob' | 'tree' | 'commit';
  sha: string;
  size?: number;
};

@Injectable()
export class GithubApiClientService {
  constructor(private readonly config: AppConfigService) {}

  async exchangeCode(code: string): Promise<GithubOAuthToken> {
    const clientId = this.config.githubOAuthClientId;
    const clientSecret = this.config.githubOAuthClientSecret;
    if (!clientId || !clientSecret) {
      throw new BadRequestException('GITHUB_OAUTH_NOT_CONFIGURED');
    }
    return this.requestOAuthToken({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      redirect_uri: this.config.githubOAuthCallbackUrl,
    });
  }

  async refreshAccessToken(refreshToken: string): Promise<GithubOAuthToken> {
    const clientId = this.config.githubOAuthClientId;
    const clientSecret = this.config.githubOAuthClientSecret;
    if (!clientId || !clientSecret) {
      throw new BadRequestException('GITHUB_OAUTH_NOT_CONFIGURED');
    }
    return this.requestOAuthToken({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    });
  }

  private async requestOAuthToken(
    body: Record<string, string>,
  ): Promise<GithubOAuthToken> {
    const response = await fetch(
      'https://github.com/login/oauth/access_token',
      {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      },
    );
    const payload = (await response.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    const token = stringField(payload, 'access_token');
    if (!response.ok || !token) {
      throw new BadGatewayException({
        code: 'GITHUB_OAUTH_EXCHANGE_FAILED',
        message:
          stringField(payload, 'error_description') ??
          'GitHub OAuth exchange failed',
      });
    }
    return {
      accessToken: token,
      refreshToken: stringField(payload, 'refresh_token'),
      accessTokenExpiresIn: numberField(payload, 'expires_in'),
      refreshTokenExpiresIn: numberField(payload, 'refresh_token_expires_in'),
      scopes: (stringField(payload, 'scope') ?? '')
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean),
    };
  }

  async getUser(token: string): Promise<{ id: number; login: string }> {
    const value = await this.request<Record<string, unknown>>(token, '/user');
    const id = numberField(value, 'id');
    const login = stringField(value, 'login');
    if (!id || !login)
      throw new GithubApiError(
        502,
        'GITHUB_IDENTITY_INVALID',
        'Invalid GitHub identity response',
      );
    return { id, login };
  }

  async listRepositories(token: string): Promise<GithubRepository[]> {
    const repositories = new Map<number, GithubRepository>();
    for (let page = 1; page <= 10; page += 1) {
      const rows = await this.request<Array<Record<string, unknown>>>(
        token,
        `/user/repos?affiliation=owner,collaborator,organization_member&sort=updated&per_page=100&page=${page}`,
      );
      for (const row of rows) {
        const repository = mapRepository(row);
        repositories.set(repository.id, repository);
      }
      if (rows.length < 100) break;
    }
    return [...repositories.values()];
  }

  async createRepository(
    token: string,
    input: { name: string; description?: string; isPrivate: boolean },
  ): Promise<GithubRepository> {
    const value = await this.request<Record<string, unknown>>(
      token,
      '/user/repos',
      {
        method: 'POST',
        body: JSON.stringify({
          name: input.name,
          description: input.description,
          private: input.isPrivate,
          auto_init: true,
        }),
      },
    );
    return { ...mapRepository(value), canPush: true };
  }

  async getRepository(
    token: string,
    repositoryId: number,
  ): Promise<GithubRepository> {
    return mapRepository(
      await this.request<Record<string, unknown>>(
        token,
        `/repositories/${repositoryId}`,
      ),
    );
  }

  async getHead(token: string, owner: string, repo: string, branch: string) {
    const value = await this.request<Record<string, unknown>>(
      token,
      `/repos/${segment(owner)}/${segment(repo)}/git/ref/heads/${segment(branch)}`,
    );
    const object = objectField(value, 'object');
    const sha = stringField(object, 'sha');
    if (!sha)
      throw new GithubApiError(
        502,
        'GITHUB_REF_INVALID',
        'Invalid GitHub ref response',
      );
    return sha;
  }

  async readFiles(
    token: string,
    owner: string,
    repo: string,
    headSha: string,
    rootPath: string,
  ): Promise<Map<string, string>> {
    const commit = await this.request<Record<string, unknown>>(
      token,
      `/repos/${segment(owner)}/${segment(repo)}/git/commits/${segment(headSha)}`,
    );
    const treeSha = stringField(objectField(commit, 'tree'), 'sha');
    if (!treeSha)
      throw new GithubApiError(
        502,
        'GITHUB_TREE_INVALID',
        'Invalid GitHub commit tree',
      );
    const tree = await this.request<{
      tree?: GithubTreeItem[];
      truncated?: boolean;
    }>(
      token,
      `/repos/${segment(owner)}/${segment(repo)}/git/trees/${segment(treeSha)}?recursive=1`,
    );
    if (tree.truncated) {
      throw new GithubApiError(
        409,
        'GITHUB_TREE_TOO_LARGE',
        'Repository tree is too large for safe sync',
      );
    }
    const prefix = rootPath ? `${rootPath}/` : '';
    const blobs = (tree.tree ?? []).filter(
      (item) => item.type === 'blob' && item.path.startsWith(prefix),
    );
    if (blobs.length > 2_000) {
      throw new GithubApiError(
        409,
        'GITHUB_SYNC_TOO_MANY_FILES',
        'GitHub sync root contains too many files',
      );
    }
    const totalSize = blobs.reduce((sum, item) => sum + (item.size ?? 0), 0);
    if (
      totalSize > 20_000_000 ||
      blobs.some((item) => (item.size ?? 0) > 5_000_000)
    ) {
      throw new GithubApiError(
        409,
        'GITHUB_SYNC_CONTENT_TOO_LARGE',
        'GitHub sync content exceeds safe limits',
      );
    }
    const files = new Map<string, string>();
    for (const item of blobs) {
      const blob = await this.request<Record<string, unknown>>(
        token,
        `/repos/${segment(owner)}/${segment(repo)}/git/blobs/${segment(item.sha)}`,
      );
      if (stringField(blob, 'encoding') !== 'base64') continue;
      const encoded = stringField(blob, 'content')?.replaceAll('\n', '');
      if (encoded)
        files.set(item.path, Buffer.from(encoded, 'base64').toString('utf8'));
    }
    return files;
  }

  async createCommit(input: {
    token: string;
    owner: string;
    repo: string;
    branch: string;
    expectedHeadSha: string;
    files: Map<string, string>;
    deletePaths: string[];
    message: string;
  }): Promise<string> {
    const currentHead = await this.getHead(
      input.token,
      input.owner,
      input.repo,
      input.branch,
    );
    if (currentHead !== input.expectedHeadSha) {
      throw new GithubApiError(
        409,
        'GITHUB_HEAD_CHANGED',
        'Repository changed after preview',
      );
    }
    const commit = await this.request<Record<string, unknown>>(
      input.token,
      `/repos/${segment(input.owner)}/${segment(input.repo)}/git/commits/${segment(currentHead)}`,
    );
    const baseTree = stringField(objectField(commit, 'tree'), 'sha');
    if (!baseTree)
      throw new GithubApiError(502, 'GITHUB_TREE_INVALID', 'Invalid base tree');
    const treeEntries: Array<Record<string, unknown>> = [];
    for (const [path, content] of input.files) {
      const blob = await this.request<Record<string, unknown>>(
        input.token,
        `/repos/${segment(input.owner)}/${segment(input.repo)}/git/blobs`,
        {
          method: 'POST',
          body: JSON.stringify({ content, encoding: 'utf-8' }),
        },
      );
      const blobSha = stringField(blob, 'sha');
      if (!blobSha) {
        throw new GithubApiError(
          502,
          'GITHUB_BLOB_INVALID',
          'Invalid GitHub blob response',
        );
      }
      treeEntries.push({
        path,
        mode: '100644',
        type: 'blob',
        sha: blobSha,
      });
    }
    for (const path of input.deletePaths) {
      treeEntries.push({ path, mode: '100644', type: 'blob', sha: null });
    }
    const newTree = await this.request<Record<string, unknown>>(
      input.token,
      `/repos/${segment(input.owner)}/${segment(input.repo)}/git/trees`,
      {
        method: 'POST',
        body: JSON.stringify({ base_tree: baseTree, tree: treeEntries }),
      },
    );
    const newTreeSha = stringField(newTree, 'sha');
    if (!newTreeSha) {
      throw new GithubApiError(
        502,
        'GITHUB_TREE_INVALID',
        'Invalid GitHub tree response',
      );
    }
    const newCommit = await this.request<Record<string, unknown>>(
      input.token,
      `/repos/${segment(input.owner)}/${segment(input.repo)}/git/commits`,
      {
        method: 'POST',
        body: JSON.stringify({
          message: input.message,
          tree: newTreeSha,
          parents: [currentHead],
        }),
      },
    );
    const newCommitSha = stringField(newCommit, 'sha');
    if (!newCommitSha)
      throw new GithubApiError(
        502,
        'GITHUB_COMMIT_INVALID',
        'Invalid commit response',
      );
    await this.request(
      input.token,
      `/repos/${segment(input.owner)}/${segment(input.repo)}/git/refs/heads/${segment(input.branch)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ sha: newCommitSha, force: false }),
      },
    );
    return newCommitSha;
  }

  private async request<T>(
    token: string,
    path: string,
    init: RequestInit = {},
  ): Promise<T> {
    let response: Response;
    try {
      response = await fetch(
        `${this.config.githubApiBaseUrl.replace(/\/+$/u, '')}${path}`,
        {
          ...init,
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${token}`,
            'X-GitHub-Api-Version': this.config.githubApiVersion,
            'User-Agent': 'NovelOS',
            ...init.headers,
          },
        },
      );
    } catch {
      throw new GithubApiError(
        502,
        'GITHUB_NETWORK_UNAVAILABLE',
        'GitHub is temporarily unavailable',
      );
    }
    const value = (await response.json().catch(() => null)) as T | null;
    if (!response.ok) {
      const message =
        stringField(value as Record<string, unknown> | null, 'message') ??
        `GitHub request failed (${response.status})`;
      throw new GithubApiError(
        response.status,
        `GITHUB_HTTP_${response.status}`,
        message,
      );
    }
    return value as T;
  }
}
