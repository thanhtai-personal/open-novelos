import { previousGithubManifestIds } from '@server/root/modules/github-sync/github-binding.util';
import type { GithubSyncRecord } from '@server/root/modules/github-sync/github-sync-files.util';
import type { GithubBindingRow } from '@server/root/modules/github-sync/github-sync.data-access';

export function buildGithubPullPreview(
  records: GithubSyncRecord[],
  currentRecords: GithubSyncRecord[],
  binding: GithubBindingRow,
) {
  const current = new Map(
    currentRecords
      .filter((row) => !row.deleted)
      .map((row) => [row.syncId, row]),
  );
  const incoming = new Map(records.map((row) => [row.syncId, row]));
  const creates = records.filter((row) => !current.has(row.syncId)).length;
  const updates = records.filter(
    (row) =>
      current.get(row.syncId)?.contentHash !== row.contentHash &&
      current.has(row.syncId),
  ).length;
  const previousIds = previousGithubManifestIds(binding);
  const deletes = [...current.keys()].filter(
    (syncId) => previousIds.has(syncId) && !incoming.has(syncId),
  ).length;
  const actions: Array<{
    path: string;
    action: 'CREATE' | 'UPDATE' | 'DELETE' | 'NOOP';
  }> = records.map((record) => ({
    path: record.sourceRef,
    action: !current.has(record.syncId)
      ? 'CREATE'
      : current.get(record.syncId)?.contentHash !== record.contentHash
        ? 'UPDATE'
        : 'NOOP',
  }));
  for (const [syncId, record] of current) {
    if (previousIds.has(syncId) && !incoming.has(syncId)) {
      actions.push({ path: record.sourceRef, action: 'DELETE' });
    }
  }
  return {
    counts: {
      CREATE: creates,
      UPDATE: updates,
      DELETE: deletes,
      NOOP: records.length - creates - updates,
    },
    actions,
  };
}
