import type { GithubSyncRecord } from '@server/root/modules/github-sync/github-sync-files.util';
import type { GithubBindingRow } from '@server/root/modules/github-sync/github-sync.data-access';

export function publicGithubBinding(row: GithubBindingRow | null) {
  if (!row) return null;
  return {
    projectId: row.project_id,
    repositoryId: row.repository_id,
    repository: row.repository_full_name,
    branch: row.branch,
    rootPath: row.root_path,
    canPush: row.can_push,
    lastSyncedCommitSha: row.last_synced_commit_sha,
    lastSyncedKnowledgeVersion: row.last_synced_knowledge_version,
    lastSyncMode: row.last_sync_mode,
    lastSyncedAt: row.last_synced_at,
  };
}

export function previousGithubManifestIds(
  binding: GithubBindingRow,
): Set<string> {
  const records = Array.isArray(binding.last_manifest_json?.records)
    ? (binding.last_manifest_json.records as Array<Partial<GithubSyncRecord>>)
    : [];
  return new Set(
    records.flatMap((record) =>
      typeof record.syncId === 'string' ? [record.syncId] : [],
    ),
  );
}
import { ConflictException } from '@nestjs/common';

export function assertGithubSyncNotDiverged(
  context: {
    binding: GithubBindingRow;
    project: { knowledgeVersion: number };
  },
  remoteHeadSha: string,
): void {
  const { binding, project } = context;
  if (
    binding.last_synced_commit_sha !== null &&
    binding.last_synced_knowledge_version !== null &&
    binding.last_synced_commit_sha !== remoteHeadSha &&
    binding.last_synced_knowledge_version !== project.knowledgeVersion
  ) {
    throw new ConflictException('GITHUB_SYNC_DIVERGED');
  }
}
