import type { RawLocalRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";

export function parseWorkspaceRecord(
  sourceRef: string,
  contentMd: string,
  forcedSyncId?: string,
  skillIndex?: Record<string, unknown>,
  syncMetadata?: {
    reconciliation?: {
      title: string;
      status: string;
      subtype: string;
      naturalHash: string;
    };
  } | null,
): Promise<RawLocalRecord | null>;
