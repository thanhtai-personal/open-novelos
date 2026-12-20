import type { SyncExecutionProgress, SyncPlanItem } from "@/modules/workspace-sync/domain/workspace-sync.types";

export function selectSyncExecutionItems(
  items: SyncPlanItem[],
): SyncPlanItem[];

export function selectSyncMetadataRepairItems(
  items: SyncPlanItem[],
): SyncPlanItem[];

export function selectLocalSaveExecutionItems(
  items: SyncPlanItem[],
  sourceRefs: string[],
): SyncPlanItem[];

export function syncExecutionProgress(
  items: SyncPlanItem[],
  processed: number,
): SyncExecutionProgress;
