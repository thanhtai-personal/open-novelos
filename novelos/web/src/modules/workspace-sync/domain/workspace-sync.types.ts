import type {
  WorkspaceStorageRecord,
  WorkspaceStorageRecordType,
} from "@story-markdown/workspace-storage-record.mjs";

export type SyncDirection =
  "LOCAL_TO_CLOUD" | "CLOUD_TO_LOCAL" | "BIDIRECTIONAL";

export type SyncRecordType = WorkspaceStorageRecordType;

export type SyncAction =
  | "CREATE_LOCAL"
  | "CREATE_CLOUD"
  | "DELETE_LOCAL"
  | "DELETE_CLOUD"
  | "UPDATE_LOCAL"
  | "UPDATE_CLOUD"
  | "CONFLICT"
  | "NOOP"
  | "SKIP";

export type ConflictResolution = "USE_LOCAL" | "USE_CLOUD" | "MERGE" | "SKIP";

export type SyncConflictReason =
  | "BOTH_CHANGED"
  | "TARGET_CHANGED"
  | "LOCAL_DELETED"
  | "CLOUD_DELETED"
  | "UNRELATED_COPIES";

export interface WorkspaceManifest {
  formatVersion: 1;
  workspaceId: string;
  localAuthorId: string;
  name: string;
  storage: "local-markdown";
}

export type WorkspaceSyncRecord = WorkspaceStorageRecord & {
  /** Browse-only metadata; absent for older Local records. */
  summary?: string;
  tags?: string[];
  sceneType?: string;
  facets?: string;
  scope?: "GLOBAL" | "AUTHOR" | "PROJECT";
  updatedAt?: string | null;
  useWhen?: string[];
};

export interface RawLocalRecord extends Omit<WorkspaceSyncRecord, "syncId"> {
  syncId: string | null;
}

export interface SyncMappingEntry {
  syncId: string;
  recordType: SyncRecordType;
  localPath?: string;
  cloudId?: string;
  baseHash?: string;
  cloudRevision?: number;
  lastSyncedAt?: string;
}

export interface SyncRegistry {
  formatVersion: 1;
  remoteProjectId?: string;
  remoteProjectSyncId?: string;
  pendingCloudCommitCount?: number;
  mappings: Record<string, SyncMappingEntry>;
}

export interface CloudWorkspaceSummary {
  id: string;
  syncId: string;
  ownerUserId: string | null;
  ownerDisplayName?: string | null;
  ownerEmail?: string | null;
  slug: string;
  name: string;
  status: string;
  knowledgeVersion: number;
  revision: number;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceAssignableAuthor {
  id: string;
  email: string | null;
  displayName: string | null;
  role: "editor" | "admin";
}

export interface WorkspaceOwnerTransferRequest {
  id: string;
  projectId: string;
  projectName: string;
  projectSlug: string;
  currentOwnerUserId: string;
  requestedOwnerUserId: string;
  requestedOwnerDisplayName: string | null;
  requestedOwnerEmail: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
}

export interface CloudRecordWriteResult {
  syncId: string;
  cloudId: string;
  revision: number;
  versionId?: string;
  versionNumber?: number;
  contentHash: string;
}

export type VersionedSyncRecordType = "DOCUMENT" | "ENTITY" | "PROJECT_DATA";

export interface WorkspaceRecordVersionSummary {
  id: string;
  versionNumber: number;
  versionKind: "WORKING" | "RELEASE" | "PROPOSAL" | "RAW" | "EDIT" | "APPROVED" | "PUBLIC";
  status: string;
  parentVersionId: string | null;
  createdAt: string;
  createdByType: string;
  createdById: string;
  changeSummary: string | null;
  isActive: boolean;
}

export interface WorkspaceRecordVersionHistory {
  recordType: VersionedSyncRecordType;
  syncId: string;
  cloudId: string;
  activeVersionId: string | null;
  branchVersionIds?: {
    raw: string | null;
    edit: string | null;
    approved: string | null;
    public: string | null;
  } | null;
  versions: WorkspaceRecordVersionSummary[];
}

export interface WorkspaceRecordVersionSnapshot {
  recordType: VersionedSyncRecordType;
  syncId: string;
  cloudId: string;
  activeVersionId: string | null;
  version: WorkspaceRecordVersionSummary & {
    contentMd: string;
    contentJson: Record<string, unknown> | null;
  };
}

export type CloudBrowseRecordType = "DOCUMENT" | "PROJECT_DATA" | "ENTITY" | "IDEA" | "MOTIF" | "SKILL";

export type CloudRecordSummary = Pick<WorkspaceSyncRecord,
  "syncId" | "recordType" | "subtype" | "title" | "sourceRef" | "status"> & {
  cloudId: string;
  revision: number;
  versionId: string | null;
  versionNumber: number | null;
  versionKind: WorkspaceSyncRecord["versionKind"] | null;
  chapterNumber: number | null;
  deleted: false;
  summary?: string;
  tags?: string[];
  sceneType?: string;
  facets?: string;
  scope?: "GLOBAL" | "AUTHOR" | "PROJECT";
  updatedAt?: string | null;
  useWhen?: string[];
};

export interface CloudRecordPage {
  items: CloudRecordSummary[];
  nextCursor: string | null;
  totalCount?: number;
}

export type ResourceExplorerFacet = { value: string; count: number };

export type ResourceExplorerFacetCounts = {
  type: ResourceExplorerFacet[];
  category: ResourceExplorerFacet[];
  sceneType: ResourceExplorerFacet[];
  status: ResourceExplorerFacet[];
  tag: ResourceExplorerFacet[];
  format: ResourceExplorerFacet[];
  scope: ResourceExplorerFacet[];
};

export type ResourceExplorerPageInput = {
  view: "source" | "style" | "worldHistory" | "library" | "referencePicker";
  page: number;
  pageSize: number;
  q?: string;
  recordType?: CloudBrowseRecordType;
  category?: string;
  status?: string;
  tag?: string;
  format?: string;
  scope?: "GLOBAL" | "AUTHOR" | "PROJECT";
  group?: "none" | "type" | "category" | "status";
  sort?: "default" | "title-asc" | "title-desc" | "updated-desc";
  selectedSyncId?: string;
};

export type ResourceExplorerPage = CloudRecordPage & {
  selectedPage: number | null;
  facetCounts?: ResourceExplorerFacetCounts;
};

export interface CloudSnapshot {
  project: CloudWorkspaceSummary;
  records: WorkspaceSyncRecord[];
  chapterRawRecords?: WorkspaceSyncRecord[];
  chapterApprovedRecords?: WorkspaceSyncRecord[];
}

export interface SyncPlanItem {
  syncId: string;
  action: SyncAction;
  reason?: SyncConflictReason;
  local?: WorkspaceSyncRecord;
  cloud?: WorkspaceSyncRecord;
  mapping?: SyncMappingEntry;
}

export interface SyncPlan {
  direction: SyncDirection;
  force?: boolean;
  items: SyncPlanItem[];
  counts: Record<SyncAction, number>;
}

export interface SyncPreparation {
  project: CloudWorkspaceSummary;
  plan: SyncPlan;
  registry: SyncRegistry;
  linkedLocalRecords: number;
}

export interface SyncExecutionResult {
  completed: number;
  skipped: number;
  conflicts: SyncPlanItem[];
  partial: SyncPlanItem[];
  cloudChanges: number;
  committedKnowledgeVersion?: number;
  pendingCloudCommitCount: number;
  commitError?: string;
  storyGraphSynced?: boolean;
  storyGraphUnchanged?: boolean;
  storyGraphError?: string;
  failures: Array<{
    syncId: string;
    sourceRef: string;
    message: string;
  }>;
}

export interface SyncExecutionProgress {
  processed: number;
  total: number;
  action: SyncAction | null;
  sourceRef: string;
}

export interface ConflictDraft {
  syncId: string;
  baseContent: string;
  localContent: string;
  cloudContent: string;
  mergedContent: string;
  hasUnresolvedMarkers: boolean;
}

export interface ConflictResolutionResult {
  syncId: string;
  status: "RESOLVED" | "SKIPPED" | "PARTIALLY_APPLIED";
  cloudChanges: number;
  pendingCloudCommitCount: number;
  knowledgeVersion?: number;
  message?: string;
}

export interface CloudSession {
  expiresAt: number;
  userId: string;
  email: string | null;
}

export interface RecentLocalWorkspace {
  workspaceId: string;
  name: string;
  savedAt: string;
  remoteProjectId?: string;
  lastSyncAt?: string;
  lastSyncState?: "SYNCED" | "COMMIT_PENDING" | "CONFLICT" | "PARTIAL";
  lastSyncCompleted?: number;
  lastSyncConflictCount?: number;
  lastSyncPartialCount?: number;
}

export interface CloudApiErrorShape {
  code?: string;
  message: string;
  status: number;
}
