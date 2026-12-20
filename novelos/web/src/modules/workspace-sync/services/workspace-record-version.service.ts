import { cloudWorkspaceApi } from "@/modules/workspace-sync/api/cloud-workspace.api";
import type { VersionedSyncRecordType } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { forkCloudVersionAsWorking } from "@/modules/workspace-sync/api/workspace-record-version.api";

export const workspaceRecordVersionService = {
  list(projectId: string, recordType: VersionedSyncRecordType, syncId: string) {
    return cloudWorkspaceApi.listRecordVersions(projectId, recordType, syncId);
  },

  read(
    projectId: string,
    recordType: VersionedSyncRecordType,
    syncId: string,
    versionId: string,
  ) {
    return cloudWorkspaceApi.getRecordVersion(projectId, recordType, syncId, versionId);
  },

  forkVersionAsWorking(projectId: string, recordType: VersionedSyncRecordType, syncId: string, versionId: string) {
    return forkCloudVersionAsWorking(projectId, recordType, syncId, versionId);
  },
};
