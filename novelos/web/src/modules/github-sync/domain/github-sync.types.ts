import type { CloudWorkspaceSummary } from "@/modules/workspace-sync/domain/workspace-sync.types";

export type GithubSyncDirection = "CLOUD_TO_GITHUB" | "GITHUB_TO_CLOUD";

export type GithubConnectionStatus = {
  configured: boolean;
  connected: boolean;
  githubLogin: string | null;
  scopes: string[];
  connectedAt: string | null;
};

export type GithubRepository = {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  defaultBranch: string;
  canPush: boolean;
};

export type GithubProjectBinding = {
  projectId: string;
  repositoryId: number;
  repository: string;
  branch: string;
  rootPath: string;
  canPush: boolean;
  lastSyncedCommitSha: string | null;
  lastSyncedKnowledgeVersion: number | null;
  lastSyncMode: "DIRECT" | "PLUGIN" | null;
  lastSyncedAt: string | null;
};

export type GithubBindingResponse = {
  project: CloudWorkspaceSummary;
  binding: GithubProjectBinding | null;
};

export type GithubSyncPreview = {
  direction: GithubSyncDirection;
  repository: string;
  branch: string;
  rootPath: string;
  headSha: string;
  knowledgeVersion: number;
  counts: Record<"CREATE" | "UPDATE" | "DELETE" | "NOOP", number>;
  actions?: Array<{
    action: "CREATE" | "UPDATE" | "DELETE" | "NOOP";
    path: string;
  }>;
};

export type GithubSyncResult = {
  status: "SYNCED" | "UP_TO_DATE" | "PLUGIN_REQUIRED";
  mode: "DIRECT" | "PLUGIN";
  reason?: string;
  commitSha?: string;
  knowledgeVersion?: number;
  changedCount?: number;
  handoff?: { id: string; expiresAt: string; [key: string]: unknown };
  instructions?: string;
};
