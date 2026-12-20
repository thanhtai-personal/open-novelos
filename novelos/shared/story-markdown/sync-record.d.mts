export interface HashableSyncRecord {
  recordType: string;
  subtype: string;
  title: string;
  status: string;
  sourceRef: string;
  contentMd: string;
}
export function canonicalSyncRecordValue(record: HashableSyncRecord): Record<string, unknown>;
export function canonicalSyncRecordString(record: HashableSyncRecord): string;
export function hashSyncRecord(record: HashableSyncRecord): Promise<string>;
export function normalizeSourceRef(value: string): string;
