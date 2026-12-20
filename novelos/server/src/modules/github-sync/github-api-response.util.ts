import { GithubApiError } from '@server/root/modules/github-sync/github-api.error';

export type GithubRepository = {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  defaultBranch: string;
  canPush: boolean;
};

export function mapGithubRepository(
  value: Record<string, unknown>,
): GithubRepository {
  const owner = githubObjectField(value, 'owner');
  const permissions = githubObjectField(value, 'permissions');
  const id = githubNumberField(value, 'id');
  const name = githubStringField(value, 'name');
  const fullName = githubStringField(value, 'full_name');
  const ownerLogin = githubStringField(owner, 'login');
  const defaultBranch = githubStringField(value, 'default_branch');
  if (
    !id ||
    !Number.isSafeInteger(id) ||
    id < 1 ||
    !name ||
    !fullName ||
    !ownerLogin ||
    !defaultBranch
  ) {
    throw new GithubApiError(
      502,
      'GITHUB_REPOSITORY_INVALID',
      'Invalid GitHub repository response',
    );
  }
  return {
    id,
    name,
    fullName,
    owner: ownerLogin,
    private: value.private === true,
    defaultBranch,
    canPush: permissions?.push === true,
  };
}

export function githubSegment(value: string): string {
  return encodeURIComponent(value);
}

export function githubObjectField(
  value: Record<string, unknown> | null,
  key: string,
): Record<string, unknown> | null {
  const field = value?.[key];
  return field && typeof field === 'object' && !Array.isArray(field)
    ? (field as Record<string, unknown>)
    : null;
}

export function githubStringField(
  value: Record<string, unknown> | null,
  key: string,
): string | null {
  const field = value?.[key];
  return typeof field === 'string' && field.trim() ? field : null;
}

export function githubNumberField(
  value: Record<string, unknown> | null,
  key: string,
): number | null {
  const field = value?.[key];
  return typeof field === 'number' && Number.isFinite(field) ? field : null;
}
