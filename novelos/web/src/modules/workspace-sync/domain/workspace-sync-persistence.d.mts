import type { SyncExecutionResult } from "./workspace-sync.types";

export interface PersistedSyncOutcome {
  lastSyncAt: string;
  lastSyncState: "SYNCED" | "COMMIT_PENDING" | "CONFLICT" | "PARTIAL";
  lastSyncCompleted: number;
  lastSyncConflictCount: number;
  lastSyncPartialCount: number;
}

export function persistedSyncOutcome(
  result: Pick<
    SyncExecutionResult,
    | "completed"
    | "conflicts"
    | "partial"
    | "pendingCloudCommitCount"
    | "failures"
    | "storyGraphError"
  >,
  syncedAt?: string,
): PersistedSyncOutcome;
