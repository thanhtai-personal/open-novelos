import type { SyncPlanItem, WorkspaceSyncRecord } from "./workspace-sync.types";
export function hydrateSyncManifestRecords(
  records: WorkspaceSyncRecord[],
  plan: SyncPlanItem[],
  read: (record: WorkspaceSyncRecord) => Promise<WorkspaceSyncRecord>,
): Promise<WorkspaceSyncRecord[]>;
