import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";

export function parseLocalProjectDataRecord(
  sourceRef: string,
  sourceContent: string,
  forcedSyncId?: string,
): Promise<WorkspaceSyncRecord | null>;

export function parseCloudProjectDataForLocalWrite(
  targetPath: string,
  cloudRecord: WorkspaceSyncRecord,
): Promise<{ content: string; parsed: WorkspaceSyncRecord }>;

export function isProjectDataRecord(record: unknown): record is WorkspaceSyncRecord;
