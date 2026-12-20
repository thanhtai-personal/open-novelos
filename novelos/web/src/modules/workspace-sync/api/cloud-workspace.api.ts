import type {
  CloudSnapshot,
  CloudRecordPage,
  ResourceExplorerPage,
  ResourceExplorerPageInput,
  CloudBrowseRecordType,
  CloudWorkspaceSummary,
  WorkspaceSyncRecord,
  WorkspaceAssignableAuthor,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
import {
  claimLegacyCloudWorkspace,
  clearCloudSession,
  commitCloudSync,
  createCloudWorkspace,
  deleteCloudRecord,
  getCloudSnapshot,
  getCloudManifest,
  listCloudRecordPage,
  getCloudRecordStats,
  getCloudRecordIndex,
  getCloudResourceExplorerPage,
  getCloudRecordDetail,
  findCloudDocumentBySource,
  getCloudTimelinePage,
  getCloudTimelineDetail,
  getCloudRecordVersion,
  getCloudStoryGraph,
  getCloudStoryGraphPage,
  getCloudStoryGraphMetadata,
  listCloudRecordVersions,
  listCloudWorkspaces,
  listAdminCloudWorkspaces,
  listAdminWorkspaceOwnerTransferRequests,
  listWorkspaceOwnerTransferRequests,
  listWorkspaceAssignableAuthors,
  loadCloudSession,
  upsertCloudRecord,
  uploadCloudStoryGraph,
  requestWorkspaceOwnerTransfer,
  decideWorkspaceOwnerTransfer,
} from "@/modules/workspace-sync/infrastructure/cloud-workspace.gateway";

export const cloudWorkspaceApi = {
  loadSession: loadCloudSession,
  clearSession: clearCloudSession,
  list: listCloudWorkspaces,
  listAdmin: listAdminCloudWorkspaces,
  listAssignableAuthors: listWorkspaceAssignableAuthors,
  listOwnerTransferRequests: listWorkspaceOwnerTransferRequests,
  listAdminOwnerTransferRequests: listAdminWorkspaceOwnerTransferRequests,
  requestOwnerTransfer: requestWorkspaceOwnerTransfer,
  decideOwnerTransfer: decideWorkspaceOwnerTransfer,
  create: createCloudWorkspace,
  claimLegacy: claimLegacyCloudWorkspace,
  snapshot: getCloudSnapshot,
  manifest: getCloudManifest,
  recordPage: listCloudRecordPage,
  recordStats: getCloudRecordStats,
  recordIndex: getCloudRecordIndex,
  resourceExplorerPage: getCloudResourceExplorerPage,
  recordDetail: getCloudRecordDetail,
  findDocumentBySource: findCloudDocumentBySource,
  timelinePage: getCloudTimelinePage,
  timelineDetail: getCloudTimelineDetail,
  listRecordVersions: listCloudRecordVersions,
  getRecordVersion: getCloudRecordVersion,
  storyGraph: getCloudStoryGraph,
  storyGraphMetadata: getCloudStoryGraphMetadata,
  storyGraphPage: getCloudStoryGraphPage,
  uploadStoryGraph: uploadCloudStoryGraph,
  upsertRecord: upsertCloudRecord,
  deleteRecord: deleteCloudRecord,
  commit: commitCloudSync,
} satisfies {
  loadSession: typeof loadCloudSession;
  clearSession: typeof clearCloudSession;
  list: () => Promise<CloudWorkspaceSummary[]>;
  listAdmin: () => Promise<CloudWorkspaceSummary[]>;
  listAssignableAuthors: () => Promise<WorkspaceAssignableAuthor[]>;
  listOwnerTransferRequests: typeof listWorkspaceOwnerTransferRequests;
  listAdminOwnerTransferRequests: typeof listAdminWorkspaceOwnerTransferRequests;
  requestOwnerTransfer: typeof requestWorkspaceOwnerTransfer;
  decideOwnerTransfer: typeof decideWorkspaceOwnerTransfer;
  create: (input: {
    name: string;
    slug: string;
    syncId?: string;
  }) => Promise<CloudWorkspaceSummary>;
  claimLegacy: (
    projectRef: string,
    ownerUserId: string,
  ) => Promise<CloudWorkspaceSummary>;
  snapshot: (projectRef: string) => Promise<CloudSnapshot>;
  manifest: (projectRef: string) => Promise<CloudSnapshot>;
  recordPage: (projectRef: string, input: { recordType: CloudBrowseRecordType; subtype?: string; status?: string; tag?: string; sceneType?: string; q?: string; limit?: number; cursor?: string | null; sort?: "chapter-asc" | "chapter-desc"; branch?: "RAW" }) => Promise<CloudRecordPage>;
  recordDetail: typeof getCloudRecordDetail;
  recordStats: typeof getCloudRecordStats;
  recordIndex: typeof getCloudRecordIndex;
  resourceExplorerPage: (projectRef: string, input: ResourceExplorerPageInput) => Promise<ResourceExplorerPage>;
  findDocumentBySource: typeof findCloudDocumentBySource;
  timelinePage: typeof getCloudTimelinePage;
  timelineDetail: typeof getCloudTimelineDetail;
  listRecordVersions: typeof listCloudRecordVersions;
  getRecordVersion: typeof getCloudRecordVersion;
  storyGraph: typeof getCloudStoryGraph;
  storyGraphMetadata: typeof getCloudStoryGraphMetadata;
  storyGraphPage: typeof getCloudStoryGraphPage;
  uploadStoryGraph: typeof uploadCloudStoryGraph;
  upsertRecord: (
    projectRef: string,
    record: WorkspaceSyncRecord,
    expectedRevision?: number,
    options?: { upgradeVersion?: boolean },
  ) => ReturnType<typeof upsertCloudRecord>;
  deleteRecord: typeof deleteCloudRecord;
  commit: typeof commitCloudSync;
};
