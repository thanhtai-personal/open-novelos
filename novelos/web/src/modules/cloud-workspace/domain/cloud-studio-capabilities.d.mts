import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";

export interface CloudStudioCapability {
  visible: true;
  kind: "cloud-records" | "cloud-graph" | "cloud-summary" | "cloud-review" | "local-permission" | "workspace-sync";
}

export function cloudStudioCapability(tab: StudioTab): CloudStudioCapability;
export function cloudTabNeedsWorkspaceSnapshot(tab: StudioTab): boolean;
export function cloudTabNeedsLocalWorkspaceRecords(tab: StudioTab): boolean;
export function hasAuthorChapterWorking(records: WorkspaceSyncRecord[], syncId: string | null | undefined): boolean;
export function recordsForCloudStudioTab(
  tab: StudioTab,
  records: WorkspaceSyncRecord[],
  chapterRawRecords?: WorkspaceSyncRecord[],
  chapterApprovedRecords?: WorkspaceSyncRecord[],
): WorkspaceSyncRecord[];
