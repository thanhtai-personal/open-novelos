import type { WorkspaceStorageRecord } from '@server/root/shared/story-markdown/workspace-storage-record.mjs';

export type GithubSyncRecord = WorkspaceStorageRecord;

export type GithubSnapshot = {
  project: {
    id: string;
    syncId: string;
    knowledgeVersion: number;
  };
  records: GithubSyncRecord[];
};

export type GithubManifestRecord = Pick<
  GithubSyncRecord,
  | 'syncId'
  | 'recordType'
  | 'subtype'
  | 'title'
  | 'sourceRef'
  | 'status'
  | 'contentJson'
  | 'contentHash'
> & {
  path: string;
};

export type GithubSyncManifest = {
  formatVersion: 1;
  projectSyncId: string;
  knowledgeVersion: number;
  baseCommitSha: string | null;
  records: GithubManifestRecord[];
  files: Array<{ path: string; sha256: string }>;
};

export type GithubFileSet = {
  files: Map<string, string>;
  manifest: GithubSyncManifest;
};

export type GithubPushAction = {
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'NOOP';
  path: string;
};
