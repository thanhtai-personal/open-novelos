import { authenticatedApiRequest } from "@/modules/auth/infrastructure/auth.gateway";
import type {
  GithubBindingResponse,
  GithubConnectionStatus,
  GithubRepository,
  GithubSyncDirection,
  GithubSyncPreview,
  GithubSyncResult,
} from "@/modules/github-sync/domain/github-sync.types";
import type { CloudWorkspaceSummary } from "@/modules/workspace-sync/domain/workspace-sync.types";

const base = "/github-sync";

export function getGithubConnection() {
  return authenticatedApiRequest<GithubConnectionStatus>(`${base}/connection`);
}

export function startGithubConnection() {
  return authenticatedApiRequest<{ authorizationUrl: string }>(
    `${base}/connection/start`,
    { method: "POST", body: "{}" },
  );
}

export function disconnectGithub() {
  return authenticatedApiRequest<{ disconnected: true }>(`${base}/connection`, {
    method: "DELETE",
  });
}

export function listGithubRepositories() {
  return authenticatedApiRequest<GithubRepository[]>(`${base}/repositories`);
}

export function createGithubRepository(input: {
  name: string;
  description?: string;
  isPrivate: boolean;
}) {
  return authenticatedApiRequest<GithubRepository>(`${base}/repositories`, {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function listAuthorCloudProjects() {
  return authenticatedApiRequest<CloudWorkspaceSummary[]>("/workspaces/cloud");
}

export function getGithubBinding(projectId: string) {
  return authenticatedApiRequest<GithubBindingResponse>(
    `${base}/projects/${encodeURIComponent(projectId)}/binding`,
  );
}

export function saveGithubBinding(
  projectId: string,
  input: { repositoryId: number; branch: string; rootPath: string },
) {
  return authenticatedApiRequest<GithubBindingResponse>(
    `${base}/projects/${encodeURIComponent(projectId)}/binding`,
    { method: "PUT", body: JSON.stringify(input) },
  );
}

export function previewGithubSync(
  projectId: string,
  direction: GithubSyncDirection,
) {
  return authenticatedApiRequest<GithubSyncPreview>(
    `${base}/projects/${encodeURIComponent(projectId)}/preview`,
    { method: "POST", body: JSON.stringify({ direction }) },
  );
}

export function runGithubSync(
  projectId: string,
  direction: GithubSyncDirection,
) {
  return authenticatedApiRequest<GithubSyncResult>(
    `${base}/projects/${encodeURIComponent(projectId)}/run`,
    { method: "POST", body: JSON.stringify({ direction }) },
  );
}
