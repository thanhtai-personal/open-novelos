import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";

export function cloudMutationCacheScope(
  record: Pick<WorkspaceSyncRecord, "syncId" | "recordType" | "subtype"> | null,
  action: "save" | "create" | "delete",
): {
  family: WorkspaceSyncRecord["recordType"];
  syncId: string;
  invalidateCounts: boolean;
  invalidateTimeline: boolean;
  invalidateGraph: boolean;
};
