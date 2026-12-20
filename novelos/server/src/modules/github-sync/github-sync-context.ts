import type { GithubSyncRecord } from '@server/root/modules/github-sync/github-sync-files.util';
import type { GithubBindingRow } from '@server/root/modules/github-sync/github-sync.data-access';

export type GithubSyncContext = {
  userId: string;
  binding: GithubBindingRow;
  project: {
    id: string;
    syncId: string;
    name: string;
    knowledgeVersion: number;
  };
  records: GithubSyncRecord[];
  token?: string;
};
