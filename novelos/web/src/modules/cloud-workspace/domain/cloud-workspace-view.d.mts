import type {
  CloudSnapshot,
  CloudWorkspaceSummary,
  SyncRecordType,
  WorkspaceSyncRecord,
} from "@/modules/workspace-sync/domain/workspace-sync.types";

export interface CloudWorkspaceRecordGroup {
  recordType: SyncRecordType;
  count: number;
}

export interface CloudWorkspaceView {
  project: CloudWorkspaceSummary;
  records: WorkspaceSyncRecord[];
  chapterRawRecords: WorkspaceSyncRecord[];
  chapterApprovedRecords: WorkspaceSyncRecord[];
  totalRecords: number;
  groups: CloudWorkspaceRecordGroup[];
}

export function buildCloudWorkspaceView(
  snapshot: CloudSnapshot,
): CloudWorkspaceView;

export function selectCloudWorkspaceRecord(
  records: WorkspaceSyncRecord[],
  syncId: string | null,
): WorkspaceSyncRecord | null;
