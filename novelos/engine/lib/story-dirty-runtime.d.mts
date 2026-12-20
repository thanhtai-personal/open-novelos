export type StoryDirtyEntry = {
  nodeId: string;
  sourcePaths: string[];
  sourceHashes: Record<string, string>;
  markedAt: string | null;
};

export type StoryDirtyLedger = {
  schemaVersion: "1.0";
  updatedAt: string | null;
  entries: StoryDirtyEntry[];
};

export function clearDirtyNodes(
  ledger?: Partial<StoryDirtyLedger> | null,
  nodeIds?: readonly string[],
  updatedAt?: string,
): StoryDirtyLedger;

export function markDirtyNodesForSourceChanges(options?: {
  ledger?: Partial<StoryDirtyLedger> | null;
  graph?: { nodes?: Array<Record<string, unknown>>; edges?: Array<Record<string, unknown>> };
  changedFiles?: Array<{ path: string; change?: string }>;
  sourceHashes?: Record<string, string>;
  markedAt?: string;
}): StoryDirtyLedger;

export function updatedDirtyNodeIdsForSourceEdits(options?: {
  sourceEdits?: Array<Record<string, any>>;
  changedFiles?: Array<{ path: string; change?: string }>;
  graph?: { nodes?: Array<Record<string, unknown>> };
}): string[];

export function withDirtyNodeState<T extends { nodes?: Array<Record<string, any>> }>(
  graph?: T,
  ledger?: Partial<StoryDirtyLedger> | null,
): T & { nodes: Array<Record<string, any>> };
