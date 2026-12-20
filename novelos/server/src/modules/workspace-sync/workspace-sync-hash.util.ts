import { createHash } from 'node:crypto';
import { canonicalWorkspaceSyncRecordString } from '@server/root/modules/workspace-sync/workspace-sync-canonical.util';

export type SyncHashInput = {
  recordType: string;
  subtype: string;
  title: string;
  status: string;
  sourceRef: string;
  contentMd: string;
  contentJson?: Record<string, unknown> | null;
};

export function hashWorkspaceSyncRecord(record: SyncHashInput): string {
  return createHash('sha256')
    .update(canonicalWorkspaceSyncRecordString(record), 'utf8')
    .digest('hex');
}
