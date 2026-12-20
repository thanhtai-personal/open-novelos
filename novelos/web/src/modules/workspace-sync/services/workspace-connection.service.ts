import type {
  CloudSnapshot,
  CloudSession,
  CloudWorkspaceSummary,
  RecentLocalWorkspace,
  SyncRegistry,
  WorkspaceAssignableAuthor,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
import { restoreWorkspaceSession } from "@/modules/workspace-sync/domain/workspace-session-restore.mjs";
import { includeActiveLocalWorkspace } from "@/modules/workspace-sync/domain/local-workspace-memory.mjs";
import { persistedSyncOutcome } from "@/modules/workspace-sync/domain/workspace-sync-persistence.mjs";
import { cloudWorkspaceApi } from "@/modules/workspace-sync/api/cloud-workspace.api";
import {
  localWorkspaceApi,
  type LocalWorkspace,
} from "@/modules/workspace-sync/api/local-workspace.api";
import type { WorkspaceIdeaProjectSeed } from "@/modules/studio/domain/workspace-idea-project-scaffold.mjs";

export const LOCAL_WORKSPACE_CHANGED_EVENT = "novelos:local-workspace-changed";

function notifyLocalWorkspaceChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(LOCAL_WORKSPACE_CHANGED_EVENT));
  }
}

export const workspaceConnectionService = {
  supportsLocalWorkspace(): boolean {
    return localWorkspaceApi.supported();
  },

  async chooseLocalWorkspace(name?: string): Promise<LocalWorkspace> {
    const handle = await localWorkspaceApi.chooseDirectory();
    const workspace = await localWorkspaceApi.open(handle, name);
    notifyLocalWorkspaceChanged();
    return workspace;
  },

  async createLocalWorkspaceFromIdea(idea: WorkspaceIdeaProjectSeed) {
    if (!localWorkspaceApi.supported()) {
      throw new Error(
        "Trình duyệt hiện tại không hỗ trợ Local Workspace. Hãy dùng trình duyệt Chromium trong ngữ cảnh HTTPS.",
      );
    }
    const handle = await localWorkspaceApi.chooseDirectory();
    const workspace = await localWorkspaceApi.open(handle, idea.title);
    const project = await localWorkspaceApi.bootstrapFromIdea(workspace, idea);
    notifyLocalWorkspaceChanged();
    return { ...project, workspace };
  },

  async openRecentLocalWorkspace(workspaceId: string): Promise<LocalWorkspace> {
    const handle = await localWorkspaceApi.loadHandle(workspaceId);
    if (!handle) {
      throw new Error(
        "Không tìm thấy quyền truy cập workspace đã lưu. Hãy chọn lại thư mục.",
      );
    }
    const granted = await localWorkspaceApi.ensurePermission(handle, true);
    if (!granted) {
      throw new Error("Bạn chưa cấp lại quyền đọc/ghi cho Local Workspace.");
    }
    const workspace = await localWorkspaceApi.open(
      handle,
      undefined,
      workspaceId,
    );
    notifyLocalWorkspaceChanged();
    return workspace;
  },

  listRecentLocalWorkspaces(): Promise<RecentLocalWorkspace[]> {
    return localWorkspaceApi.listRecent();
  },

  async restoreRecentLocalWorkspace(
    requestedCloudProjectId?: string,
    requestedLocalWorkspaceId?: string,
  ): Promise<{
    workspace: LocalWorkspace | null;
    registry: SyncRegistry | null;
    recents: RecentLocalWorkspace[];
    issue:
      | import("@/modules/workspace-sync/domain/workspace-session-restore.mjs").WorkspaceRestoreIssue
      | null;
  }> {
    const active = localWorkspaceApi.loadActive();
    const recents = includeActiveLocalWorkspace(
      await localWorkspaceApi.listRecent(),
      active,
    ) as RecentLocalWorkspace[];
    const restored = await restoreWorkspaceSession({
      recents,
      requestedCloudProjectId,
      requestedLocalWorkspaceId,
      activeLocalWorkspaceId: active?.workspaceId,
      loadHandle: localWorkspaceApi.loadHandle,
      hasReadWritePermission: (handle) =>
        localWorkspaceApi.ensurePermission(handle, false),
      openWorkspace: (handle, expectedWorkspaceId) =>
        localWorkspaceApi.open(handle, undefined, expectedWorkspaceId),
      readRegistry: localWorkspaceApi.readRegistry,
      rememberCloudProject: localWorkspaceApi.rememberCloudProject,
    });
    return {
      workspace: restored?.workspace ?? null,
      registry: restored?.registry ?? null,
      recents,
      issue: restored.issue,
    };
  },

  loadCloudSession(): CloudSession | null {
    return cloudWorkspaceApi.loadSession();
  },

  signOutCloud(): void {
    cloudWorkspaceApi.clearSession();
  },

  listCloudWorkspaces(): Promise<CloudWorkspaceSummary[]> {
    return cloudWorkspaceApi.list();
  },

  listAdminCloudWorkspaces(): Promise<CloudWorkspaceSummary[]> {
    return cloudWorkspaceApi.listAdmin();
  },

  listAssignableAuthors(): Promise<WorkspaceAssignableAuthor[]> {
    return cloudWorkspaceApi.listAssignableAuthors();
  },

  listOwnerTransferRequests() {
    return cloudWorkspaceApi.listOwnerTransferRequests();
  },

  listAdminOwnerTransferRequests() {
    return cloudWorkspaceApi.listAdminOwnerTransferRequests();
  },

  requestOwnerTransfer(projectRef: string, requestedOwnerUserId: string) {
    return cloudWorkspaceApi.requestOwnerTransfer(
      projectRef,
      requestedOwnerUserId,
    );
  },

  decideOwnerTransfer(requestId: string, decision: "APPROVE" | "REJECT") {
    return cloudWorkspaceApi.decideOwnerTransfer(requestId, decision);
  },

  readCloudWorkspace(projectRef: string): Promise<CloudSnapshot> {
    return cloudWorkspaceApi.snapshot(projectRef);
  },

  async createCloudWorkspace(
    input: { name: string; slug: string; syncId?: string },
    workspace?: LocalWorkspace,
    options: { rebind?: boolean } = {},
  ): Promise<CloudWorkspaceSummary> {
    // Check the link before creating, so a refused bind cannot leave an orphan Cloud project.
    if (workspace && !options.rebind) {
      const registry = await localWorkspaceApi.readRegistry(workspace.handle);
      if (registry.remoteProjectId) {
        throw new Error(
          "Local Workspace đang liên kết với một Cloud project khác. Không đổi đích sync âm thầm.",
        );
      }
    }
    const project = await cloudWorkspaceApi.create(input);
    if (workspace) await bindCloudProject(workspace, project, options);
    return project;
  },

  async claimLegacyCloudWorkspace(
    projectRef: string,
    ownerUserId: string,
    workspace?: LocalWorkspace,
  ): Promise<CloudWorkspaceSummary> {
    const project = await cloudWorkspaceApi.claimLegacy(
      projectRef,
      ownerUserId,
    );
    if (workspace) await bindCloudProject(workspace, project);
    return project;
  },

  bindCloudProject,

  async readRegistry(workspace: LocalWorkspace): Promise<SyncRegistry> {
    return localWorkspaceApi.readRegistry(workspace.handle);
  },

  scanLocalWorkspace(workspace: LocalWorkspace) {
    return localWorkspaceApi.scan(workspace);
  },

  ensureLocalSyncIds(
    workspace: LocalWorkspace,
    records: import("@/modules/workspace-sync/domain/workspace-sync.types").RawLocalRecord[],
  ) {
    return localWorkspaceApi.ensureSyncIds(workspace, records);
  },

  readLocalStoryGraph(workspace: LocalWorkspace) {
    return localWorkspaceApi.readStoryGraph(workspace);
  },

  writeLocalRecord(
    workspace: LocalWorkspace,
    record: import("@/modules/workspace-sync/domain/workspace-sync.types").WorkspaceSyncRecord,
    currentPath?: string,
    expectedContent?: string | null,
  ) {
    return localWorkspaceApi.writeRecord(
      workspace,
      record,
      currentPath,
      expectedContent,
    );
  },

  rememberSyncOutcome(
    workspace: LocalWorkspace,
    result: import("@/modules/workspace-sync/domain/workspace-sync.types").SyncExecutionResult,
  ): Promise<void> {
    return localWorkspaceApi.rememberSyncOutcome(
      workspace.manifest.workspaceId,
      persistedSyncOutcome(result),
    );
  },
};

/**
 * Binds a Local Workspace to a Cloud project. Moving it to a different project (for
 * example, to hand a project over to a new owner) is allowed only with an explicit
 * `rebind`, so the sync target is never changed silently.
 */
async function bindCloudProject(
  workspace: LocalWorkspace,
  project: CloudWorkspaceSummary,
  options: { rebind?: boolean } = {},
): Promise<SyncRegistry> {
  const registry = await localWorkspaceApi.readRegistry(workspace.handle);
  const linkedElsewhere =
    Boolean(registry.remoteProjectId) && registry.remoteProjectId !== project.id;
  if (linkedElsewhere && !options.rebind) {
    throw new Error(
      "Local Workspace đang liên kết với một Cloud project khác. Không đổi đích sync âm thầm.",
    );
  }

  const next: SyncRegistry = {
    ...(linkedElsewhere ? detachFromPreviousCloud(registry) : registry),
    remoteProjectId: project.id,
    remoteProjectSyncId: project.syncId,
  };
  await localWorkspaceApi.writeRegistry(workspace.handle, next);
  await localWorkspaceApi.rememberCloudProject(
    workspace.manifest.workspaceId,
    project.id,
  );
  notifyLocalWorkspaceChanged();
  return next;
}

/**
 * Keeps each record's identity and local path but drops everything that describes the
 * previous Cloud project (cloud id, base hash, revision). Without those baselines the
 * next preview treats both sides as unsynced, so the author reviews every difference
 * instead of the sync trusting another project's history.
 */
function detachFromPreviousCloud(registry: SyncRegistry): SyncRegistry {
  return {
    ...registry,
    remoteProjectId: undefined,
    remoteProjectSyncId: undefined,
    pendingCloudCommitCount: undefined,
    mappings: Object.fromEntries(
      Object.entries(registry.mappings).map(([key, entry]) => [
        key,
        {
          syncId: entry.syncId,
          recordType: entry.recordType,
          localPath: entry.localPath,
        },
      ]),
    ),
  };
}
