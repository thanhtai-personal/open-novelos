export interface SerializableSyncRecord {
  syncId: string;
  title: string;
  contentMd?: string | null;
  contentJson?: Record<string, unknown> | null;
}
export function serializeSyncRecord(record: SerializableSyncRecord): string;
export function serializeWorkspaceManifest(manifest: object): string;
