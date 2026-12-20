import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";

export function editableCloudRecordContent(
  record: Pick<WorkspaceSyncRecord, "contentMd"> | null | undefined,
): string;

export function isCloudRecordEditDirty(
  record: Pick<WorkspaceSyncRecord, "contentMd"> | null | undefined,
  draft: string,
): boolean;

export function shouldPersistCloudRecordEdit(
  record: WorkspaceSyncRecord | null,
  draft: string,
  options?: {
    upgradeVersion?: boolean;
    contentJsonOverride?: Record<string, unknown>;
    startAuthorWorking?: boolean;
  },
): boolean;

export function buildAuthorChapterWorkingEdit(
  raw: WorkspaceSyncRecord,
): Promise<WorkspaceSyncRecord>;

export function buildCloudRecordEdit(
  current: WorkspaceSyncRecord,
  contentMd: string,
  contentJsonOverride?: Record<string, unknown>,
): Promise<WorkspaceSyncRecord>;

export function buildLocalRecordEdit(
  current: WorkspaceSyncRecord,
  contentMd: string,
): Promise<WorkspaceSyncRecord>;
