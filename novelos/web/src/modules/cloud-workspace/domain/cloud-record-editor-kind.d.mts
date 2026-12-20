import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";

export type CloudRecordEditorKind = "manuscript" | "json" | "markdown";

export function cloudRecordEditorKind(
  record:
    Pick<WorkspaceSyncRecord, "recordType" | "subtype"> | null | undefined,
): CloudRecordEditorKind;

export function cloudChapterNumber(
  record: Pick<WorkspaceSyncRecord, "sourceRef" | "title"> | null | undefined,
): number;
