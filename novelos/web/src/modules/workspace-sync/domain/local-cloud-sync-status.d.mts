import type { SyncMappingEntry } from "@/modules/workspace-sync/domain/workspace-sync.types";

export type LocalCloudSyncStatus = {
  state: "UNLINKED" | "SYNCED" | "UNSYNCED" | "COMMIT_PENDING";
  remoteProjectId: string | null;
  pendingCloudCommitCount: number;
  unsyncedCount: number;
  newCount: number;
  modifiedCount: number;
  deletedCount: number;
  syncedCount: number;
  lastSyncedAt: string | null;
};

export function summarizeLocalCloudSyncStatus(input: {
  remoteProjectId?: string;
  pendingCloudCommitCount?: number;
  mappings: Record<string, SyncMappingEntry>;
  records: Array<{ syncId: string; contentHash: string }>;
}): LocalCloudSyncStatus;
