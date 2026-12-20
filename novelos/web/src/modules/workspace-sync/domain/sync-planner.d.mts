import type {
  SyncDirection,
  SyncMappingEntry,
  SyncPlan,
  SyncPlanItem,
  WorkspaceSyncRecord,
} from "@/modules/workspace-sync/domain/workspace-sync.types";

export function buildSyncPlan(input: {
  direction: SyncDirection;
  localRecords: WorkspaceSyncRecord[];
  cloudRecords: WorkspaceSyncRecord[];
  mappings: Record<string, SyncMappingEntry> | Map<string, SyncMappingEntry>;
  force?: boolean;
}): SyncPlan;

export interface SyncPlanSummary {
  state: "READY" | "CONFLICTS_ONLY" | "NO_CHANGES";
  actionable: number;
  cloudWrites: number;
  localWrites: number;
  conflicts: number;
  unchanged: number;
  skipped: number;
  total: number;
}

export function summarizeSyncPlan(plan: SyncPlan): SyncPlanSummary;

export function noopMappingIsCurrent(item: SyncPlanItem): boolean;
