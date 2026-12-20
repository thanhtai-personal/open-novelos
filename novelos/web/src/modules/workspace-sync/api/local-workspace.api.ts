import type {
  RawLocalRecord,
  RecentLocalWorkspace,
  SyncRegistry,
  WorkspaceSyncRecord,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
import type { LocalWorkspace } from "@/modules/workspace-sync/infrastructure/local-workspace";
import {
  deleteLocalSyncRecord,
  ensureLocalSyncIds,
  openLocalWorkspace,
  parseLocalWorkspaceRecord,
  replaceLocalSyncId,
  readLocalStoryGraph,
  readLocalSourceContent,
  scanLocalWorkspace,
  writeLocalSyncRecord,
} from "@/modules/workspace-sync/infrastructure/local-workspace";
import { bootstrapLocalWorkspaceFromIdea } from "@/modules/workspace-sync/infrastructure/local-workspace-bootstrap";
import {
  readSyncBase,
  removeSyncBase,
  writeSyncBase,
} from "@/modules/workspace-sync/infrastructure/sync-base-store";
import {
  chooseLocalDirectory,
  ensureReadWritePermission,
  listRecentWorkspaceHandles,
  loadWorkspaceHandle,
  loadActiveWorkspaceMetadata,
  rememberWorkspaceCloudProject,
  rememberWorkspaceSyncOutcome,
  supportsLocalWorkspace,
} from "@/modules/workspace-sync/infrastructure/workspace-handle-store";
import {
  readSyncRegistry,
  writeSyncRegistry,
} from "@/modules/workspace-sync/infrastructure/sync-registry";
import {
  clearLocalSourceDirty,
  markLocalSourceDirty,
  readLocalSourceDirty,
  updateLocalSourceDirtyCurrent,
} from "@/modules/workspace-sync/infrastructure/local-workspace-dirty-store";

export const localWorkspaceApi = {
  supported: supportsLocalWorkspace,
  chooseDirectory: chooseLocalDirectory,
  ensurePermission: ensureReadWritePermission,
  loadHandle: loadWorkspaceHandle,
  loadActive: loadActiveWorkspaceMetadata,
  listRecent: listRecentWorkspaceHandles,
  rememberCloudProject: rememberWorkspaceCloudProject,
  rememberSyncOutcome: rememberWorkspaceSyncOutcome,
  open: openLocalWorkspace,
  scan: scanLocalWorkspace,
  ensureSyncIds: ensureLocalSyncIds,
  replaceSyncId: replaceLocalSyncId,
  readStoryGraph: readLocalStoryGraph,
  readSourceContent: readLocalSourceContent,
  parseRecord: parseLocalWorkspaceRecord,
  writeRecord: writeLocalSyncRecord,
  deleteRecord: deleteLocalSyncRecord,
  bootstrapFromIdea: bootstrapLocalWorkspaceFromIdea,
  readRegistry: readSyncRegistry,
  writeRegistry: writeSyncRegistry,
  readBase: readSyncBase,
  writeBase: writeSyncBase,
  removeBase: removeSyncBase,
  markSourceDirty: markLocalSourceDirty,
  readSourceDirty: readLocalSourceDirty,
  clearSourceDirty: clearLocalSourceDirty,
  updateDirtySourceCurrent: updateLocalSourceDirtyCurrent,
} satisfies {
  supported: () => boolean;
  chooseDirectory: () => Promise<FileSystemDirectoryHandle>;
  ensurePermission: (
    handle: FileSystemDirectoryHandle,
    request?: boolean,
  ) => Promise<boolean>;
  loadHandle: (workspaceId: string) => Promise<FileSystemDirectoryHandle | null>;
  loadActive: typeof loadActiveWorkspaceMetadata;
  listRecent: () => Promise<RecentLocalWorkspace[]>;
  rememberCloudProject: (workspaceId: string, projectId: string) => Promise<void>;
  rememberSyncOutcome: typeof rememberWorkspaceSyncOutcome;
  open: (
    handle: FileSystemDirectoryHandle,
    name?: string,
    expectedWorkspaceId?: string,
  ) => Promise<LocalWorkspace>;
  scan: (workspace: LocalWorkspace) => Promise<RawLocalRecord[]>;
  ensureSyncIds: (
    workspace: LocalWorkspace,
    records: RawLocalRecord[],
  ) => Promise<WorkspaceSyncRecord[]>;
  replaceSyncId: typeof replaceLocalSyncId;
  readStoryGraph: typeof readLocalStoryGraph;
  readSourceContent: typeof readLocalSourceContent;
  parseRecord: typeof parseLocalWorkspaceRecord;
  writeRecord: typeof writeLocalSyncRecord;
  deleteRecord: typeof deleteLocalSyncRecord;
  bootstrapFromIdea: typeof bootstrapLocalWorkspaceFromIdea;
  readRegistry: (root: FileSystemDirectoryHandle) => Promise<SyncRegistry>;
  writeRegistry: (
    root: FileSystemDirectoryHandle,
    registry: SyncRegistry,
  ) => Promise<void>;
  readBase: typeof readSyncBase;
  writeBase: typeof writeSyncBase;
  removeBase: typeof removeSyncBase;
  markSourceDirty: typeof markLocalSourceDirty;
  readSourceDirty: typeof readLocalSourceDirty;
  clearSourceDirty: typeof clearLocalSourceDirty;
  updateDirtySourceCurrent: typeof updateLocalSourceDirtyCurrent;
};

export type { LocalWorkspace };
