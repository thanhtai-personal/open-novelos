import type { StudioTab } from "@/modules/studio/domain/studio.view-types";
import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";

export function canCreateCloudRecord(tab: string): tab is StudioTab;
export function buildNewCloudRecord(
  tab: string,
  title: string,
  body: string,
  existingRecords?: WorkspaceSyncRecord[],
  syncId?: string,
): Promise<WorkspaceSyncRecord>;
