import { useRef, type Dispatch, type SetStateAction } from "react";
import type { QueryClient } from "@tanstack/react-query";
import type {
  CloudSession,
  CloudWorkspaceSummary,
  ConflictDraft,
  ConflictResolution,
  ConflictResolutionResult,
  SyncDirection,
  SyncExecutionResult,
  SyncExecutionProgress,
  SyncPlanItem,
  SyncPreparation,
  SyncRegistry,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
import {
  selectSyncExecutionItems,
  syncExecutionProgress,
} from "@/modules/workspace-sync/domain/sync-execution-policy.mjs";
import { withWorkspaceSyncLock } from "@/modules/workspace-sync/domain/workspace-sync-run-lock.mjs";
import { cloudWorkspaceQueryKeys } from "@/modules/cloud-workspace/queries/cloud-workspace.queries";
import { createConflictDraft } from "@/modules/workspace-sync/services/conflict-draft.service";
import { resolveSyncConflict } from "@/modules/workspace-sync/services/conflict-resolution.service";
import { retryPendingCloudCommit } from "@/modules/workspace-sync/services/sync-execution.service";
import { workspaceConnectionService } from "@/modules/workspace-sync/services/workspace-connection.service";
import { getWorkspaceStorageSyncAdapter } from "@/modules/storage-providers/services/workspace-storage-provider-registry";
import { workspaceSyncQueryKeys } from "@/modules/workspace-sync/queries/workspace-sync.queries";

type LocalWorkspace = Awaited<
  ReturnType<typeof workspaceConnectionService.chooseLocalWorkspace>
>;
type BusyRunner = <T>(
  label: string,
  action: () => Promise<T>,
) => Promise<T | null>;

export function useWorkspaceSyncMutationActions({
  local,
  cloudProject,
  direction,
  canPreviewSync,
  preparation,
  selectedConflictId,
  mergedContent,
  credentialSyncIssue,
  session,
  queryClient,
  runBusy,
  setError,
  setPreparation,
  setExecution,
  setSyncProgress,
  setLocalRegistry,
  setSelectedConflictId,
  setConflictDraft,
  setMergedContent,
  setResolutionResult,
  refreshRecents,
  retryCredentialSync,
}: {
  local: LocalWorkspace | null;
  cloudProject: CloudWorkspaceSummary | null;
  direction: SyncDirection;
  canPreviewSync: boolean;
  preparation: SyncPreparation | null;
  selectedConflictId: string | null;
  mergedContent: string;
  credentialSyncIssue: string[];
  session: CloudSession | null;
  queryClient: QueryClient;
  runBusy: BusyRunner;
  setError: (message: string) => void;
  setPreparation: Dispatch<SetStateAction<SyncPreparation | null>>;
  setExecution: Dispatch<SetStateAction<SyncExecutionResult | null>>;
  setSyncProgress: Dispatch<SetStateAction<SyncExecutionProgress | null>>;
  setLocalRegistry: Dispatch<SetStateAction<SyncRegistry | null>>;
  setSelectedConflictId: Dispatch<SetStateAction<string | null>>;
  setConflictDraft: Dispatch<SetStateAction<ConflictDraft | null>>;
  setMergedContent: Dispatch<SetStateAction<string>>;
  setResolutionResult: Dispatch<
    SetStateAction<ConflictResolutionResult | null>
  >;
  refreshRecents: () => Promise<void>;
  retryCredentialSync: () => Promise<void>;
}) {
  const conflictActionInFlight = useRef(false);
  const localCloudSync = getWorkspaceStorageSyncAdapter("local-cloud");

  async function invalidateCloudList(projectId = cloudProject?.id) {
    await queryClient.invalidateQueries({
      queryKey: workspaceSyncQueryKeys.all,
    });
    if (session?.userId && projectId) {
      await queryClient.invalidateQueries({
        queryKey: cloudWorkspaceQueryKeys.storyGraph(session.userId, projectId),
      });
    }
  }

  async function refreshAfterMutation() {
    if (!local || !cloudProject) return;
    const next = await localCloudSync.preview({ workspace: local, projectId: cloudProject.id, direction });
    setPreparation(next);
    setLocalRegistry(next.registry);
  }

  function resetPreview() {
    setPreparation(null);
    setExecution(null);
    setSyncProgress(null);
    setSelectedConflictId(null);
    setConflictDraft(null);
    setResolutionResult(null);
  }

  async function preview(force = false) {
    if (!local || !cloudProject || !canPreviewSync) {
      setError(
        "Hãy kết nối Local Workspace với Cloud project trước khi Preview.",
      );
      return;
    }
    if (force && direction === "BIDIRECTIONAL") {
      setError("Force Sync chỉ áp dụng cho Local → Cloud hoặc Cloud → Local.");
      return;
    }
    const next = await runBusy("preview", () =>
      withWorkspaceSyncLock(syncLockKey(local, cloudProject.id), () =>
        localCloudSync.preview({ workspace: local, projectId: cloudProject.id, direction, force }),
      ),
    );
    if (!next) return;
    setPreparation(next);
    setLocalRegistry(next.registry);
    setExecution(null);
    setResolutionResult(null);
    setSelectedConflictId(null);
    setConflictDraft(null);
  }

  async function execute() {
    if (!local || !preparation) {
      setError("Hãy Preview trước khi Sync.");
      return;
    }
    setSyncProgress(
      syncExecutionProgress(
        selectSyncExecutionItems(preparation.plan.items),
        0,
      ),
    );
    const result = await runBusy("sync", () =>
      withWorkspaceSyncLock(syncLockKey(local, preparation.project.id), () =>
        localCloudSync.execute({ workspace: local, preparation, onProgress: setSyncProgress }),
      ),
    );
    setSyncProgress(null);
    if (!result) return;
    setExecution(result);
    if (credentialSyncIssue.length) void retryCredentialSync();
    try {
      await workspaceConnectionService.rememberSyncOutcome(local, result);
      await refreshRecents();
    } catch {
      // The sync registry remains authoritative if browser metadata cannot be cached.
    }
    await invalidateCloudList(preparation.project.id);
    await refreshAfterMutation();
  }

  async function reviewConflict(item: SyncPlanItem) {
    if (!local || !cloudProject || conflictActionInFlight.current) return;
    conflictActionInFlight.current = true;
    setSelectedConflictId(item.syncId);
    setConflictDraft(null);
    setResolutionResult(null);
    try {
      const draft = await runBusy("conflict", () =>
        createConflictDraft(local, item, cloudProject.id),
      );
      if (!draft) return;
      setConflictDraft(draft);
      setMergedContent(draft.mergedContent);
    } finally {
      conflictActionInFlight.current = false;
    }
  }

  async function resolveConflict(resolution: ConflictResolution) {
    if (
      !local ||
      !preparation ||
      !selectedConflictId ||
      conflictActionInFlight.current
    )
      return;
    conflictActionInFlight.current = true;
    try {
      const result = await runBusy("resolve", async () => {
        const resolved = await withWorkspaceSyncLock(
          syncLockKey(local, preparation.project.id),
          () =>
            resolveSyncConflict({
              workspace: local,
              preparation,
              syncId: selectedConflictId,
              resolution,
              mergedContent: resolution === "MERGE" ? mergedContent : undefined,
            }),
        );
        if (resolved.status === "RESOLVED") {
          await invalidateCloudList();
          await refreshAfterMutation();
        }
        return resolved;
      });
      if (!result) return;
      setResolutionResult(result);
      if (result.status === "RESOLVED") {
        setSelectedConflictId(null);
        setConflictDraft(null);
      }
    } finally {
      conflictActionInFlight.current = false;
    }
  }

  async function retryCommit() {
    if (!local || !cloudProject) return;
    const version = await runBusy("commit", () =>
      withWorkspaceSyncLock(syncLockKey(local, cloudProject.id), () =>
        retryPendingCloudCommit(local, cloudProject.id),
      ),
    );
    if (version !== null) await refreshAfterMutation();
  }

  return {
    preview: () => preview(false),
    previewForce: () => preview(true),
    execute,
    reviewConflict,
    resolveConflict,
    retryCommit,
    cancelForce: resetPreview,
    invalidateCloudList,
    refreshAfterMutation,
  };
}

function syncLockKey(local: LocalWorkspace, cloudProjectId: string): string {
  return `${local.manifest.workspaceId}:${cloudProjectId}`;
}
