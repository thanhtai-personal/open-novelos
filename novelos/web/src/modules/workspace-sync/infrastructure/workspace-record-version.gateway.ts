import { authenticatedCloudRequest } from "@/modules/workspace-sync/infrastructure/cloud-workspace.gateway";
import type { VersionedSyncRecordType } from "@/modules/workspace-sync/domain/workspace-sync.types";

export interface ActivatedRecordVersion {
  id: string;
  syncId: string;
  revision: number;
  versionId: string;
  versionNumber: number;
  knowledgeVersion: number;
  contentMd: string;
  contentJson: Record<string, unknown> | null;
}

export function forkCloudVersionAsWorking(
  projectRef: string,
  recordType: VersionedSyncRecordType,
  syncId: string,
  versionId: string,
): Promise<ActivatedRecordVersion> {
  return authenticatedCloudRequest(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/records/${recordType}/${encodeURIComponent(syncId)}/versions/${encodeURIComponent(versionId)}/activate`,
    { method: "POST" },
  );
}
