import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CloudSession,
  CloudWorkspaceSummary,
  ConflictDraft,
  ConflictResolutionResult,
  SyncDirection,
  SyncExecutionResult,
  SyncExecutionProgress,
  SyncPreparation,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
import { buildCloudWorkspaceCreateInput } from "@/modules/workspace-sync/domain/cloud-workspace-create.mjs";
import {
  canPreviewWorkspaceSync,
  resolveWorkspaceMode,
} from "@/modules/workspace-sync/domain/workspace-link-policy.mjs";
import {
  cloudWorkspaceListQuery,
  workspaceSyncQueryKeys,
} from "@/modules/workspace-sync/queries/workspace-sync.queries";
import { cloudWorkspaceQueryKeys } from "@/modules/cloud-workspace/queries/cloud-workspace.queries";
import { workspaceConnectionService } from "@/modules/workspace-sync/services/workspace-connection.service";
import { useWorkspaceSyncUiState } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSyncUiState";
import { useWorkspaceOwnership } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceOwnership";
import { useWorkspaceLocalSelection } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceLocalSelection";
import { listOwnerlessWorkspaceProjects } from "@/modules/workspace-sync/domain/workspace-owner-assignment-policy.mjs";
import { useBrowserSession } from "@/modules/auth/presentation/hooks/useBrowserSession";
import { transferLocalAiCredentialsToCloud } from "@/modules/workspace-sync/services/ai-credential-transfer.service";
import { useWorkspaceSyncMutationActions } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSyncMutationActions";
export function useWorkspaceSyncController(
  requestedCloudProjectId?: string,
  requestedLocalWorkspaceId?: string,
  requestedLocalProjectId?: string,
) {
  const queryClient = useQueryClient();
  const localSelection = useWorkspaceLocalSelection(
    requestedCloudProjectId,
    requestedLocalWorkspaceId,
  );
  const {
    local,
    recents,
    rememberedLocal,
    localRegistry,
    linkedCloudProjectId,
    restoreIssue,
    setLocalRegistry,
    setLinkedCloudProjectId,
  } = localSelection;
  const {
    session,
    ready: sessionReady,
  } = useBrowserSession<CloudSession>(
    workspaceConnectionService.loadCloudSession,
  );
  const [cloudProject, setCloudProject] =
    useState<CloudWorkspaceSummary | null>(null);
  const [direction, setDirection] = useState<SyncDirection>("BIDIRECTIONAL");
  const [preparation, setPreparation] = useState<SyncPreparation | null>(null);
  const [execution, setExecution] = useState<SyncExecutionResult | null>(null);
  const [syncProgress, setSyncProgress] =
    useState<SyncExecutionProgress | null>(null);
  const [selectedConflictId, setSelectedConflictId] = useState<string | null>(
    null,
  );
  const [conflictDraft, setConflictDraft] = useState<ConflictDraft | null>(
    null,
  );
  const [mergedContent, setMergedContent] = useState("");
  const [resolutionResult, setResolutionResult] =
    useState<ConflictResolutionResult | null>(null);
  const [credentialSyncIssue, setCredentialSyncIssue] = useState<string[]>([]);
  const [credentialSyncBusy, setCredentialSyncBusy] = useState(false);
  const credentialSyncInFlight = useRef(false);
  const autoCredentialSyncPair = useRef("");
  const { busy, error, setError, runBusy, form } = useWorkspaceSyncUiState();
  const { cloudName, cloudSlug, claimRef, claimOwnerUserId, setCloudName } =
    form;
  const ownership = useWorkspaceOwnership();

  const cloudQuery = useQuery(cloudWorkspaceListQuery(session?.userId ?? null));
  const conflicts = useMemo(
    () =>
      preparation?.plan.items.filter((item) => item.action === "CONFLICT") ??
      [],
    [preparation],
  );
  const ownerlessProjects = useMemo(
    () =>
      listOwnerlessWorkspaceProjects(
        ownership.canAssignOwners
          ? ownership.adminProjects
          : (cloudQuery.data ?? []),
      ),
    [cloudQuery.data, ownership.adminProjects, ownership.canAssignOwners],
  );

  const transferCurrentCredentials = useCallback(async () => {
    const cloudProjectId = linkedCloudProjectId;
    const localProjectId = requestedLocalProjectId || local?.handle.name;
    if (!localProjectId || !cloudProjectId || credentialSyncInFlight.current)
      return;
    credentialSyncInFlight.current = true;
    setCredentialSyncBusy(true);
    try {
      const result = await transferLocalAiCredentialsToCloud(
        localProjectId,
        cloudProjectId,
      );
      setCredentialSyncIssue(result.failedProviders);
    } catch {
      setCredentialSyncIssue(["openai", "anthropic"]);
    } finally {
      credentialSyncInFlight.current = false;
      setCredentialSyncBusy(false);
    }
  }, [linkedCloudProjectId, local?.handle.name, requestedLocalProjectId]);

  useEffect(() => {
    const cloudProjectId = linkedCloudProjectId;
    const localProjectId = requestedLocalProjectId || local?.handle.name;
    if (!localProjectId || !cloudProjectId) return;
    const pair = `${localProjectId}:${cloudProjectId}`;
    if (autoCredentialSyncPair.current === pair) return;
    autoCredentialSyncPair.current = pair;
    void transferCurrentCredentials();
  }, [
    linkedCloudProjectId,
    local,
    requestedLocalProjectId,
    transferCurrentCredentials,
  ]);

  useEffect(() => {
    if (local) setCloudName(local.manifest.name);
  }, [local, setCloudName]);

  useEffect(() => {
    if (!cloudProject && cloudQuery.data?.length) {
      const preferredProjectId =
        requestedCloudProjectId ?? linkedCloudProjectId;
      setCloudProject(
        cloudQuery.data.find((project) => project.id === preferredProjectId) ??
          cloudQuery.data[0],
      );
    }
    if (
      cloudProject &&
      cloudQuery.data &&
      !cloudQuery.data.some((project) => project.id === cloudProject.id)
    ) {
      setCloudProject(cloudQuery.data[0] ?? null);
    }
  }, [
    cloudProject,
    cloudQuery.data,
    linkedCloudProjectId,
    requestedCloudProjectId,
  ]);

  async function chooseLocalWorkspace() {
    const result = await runBusy("local", async () => {
      const workspace = await workspaceConnectionService.chooseLocalWorkspace();
      const registry = await workspaceConnectionService.readRegistry(workspace);
      return { workspace, registry };
    });
    if (!result) return;
    localSelection.activate(result.workspace, result.registry);
    mutationActions.cancelForce();
    await localSelection.refreshRecents();
  }

  async function openRecent(workspaceId: string) {
    const result = await runBusy("local", async () => {
      const workspace =
        await workspaceConnectionService.openRecentLocalWorkspace(workspaceId);
      const registry = await workspaceConnectionService.readRegistry(workspace);
      return { workspace, registry };
    });
    if (!result) return;
    localSelection.activate(result.workspace, result.registry);
    mutationActions.cancelForce();
    await localSelection.refreshRecents();
  }

  function signOut() {
    workspaceConnectionService.signOutCloud();
    setCloudProject(null);
    setLinkedCloudProjectId(null);
    mutationActions.cancelForce();
    queryClient.removeQueries({ queryKey: workspaceSyncQueryKeys.all });
    queryClient.removeQueries({ queryKey: cloudWorkspaceQueryKeys.all });
  }

  function selectCloud(project: CloudWorkspaceSummary) {
    setCloudProject(project);
    mutationActions.cancelForce();
  }

  async function bindCloud(options: { rebind?: boolean } = {}) {
    if (!local || !cloudProject) {
      setError(
        "Hãy chọn đủ Local Workspace và Cloud project trước khi kết nối.",
      );
      return;
    }
    const registry = await runBusy("connect", () =>
      workspaceConnectionService.bindCloudProject(local, cloudProject, options),
    );
    if (!registry) return;
    setLocalRegistry(registry);
    setLinkedCloudProjectId(cloudProject.id);
    mutationActions.cancelForce();
    await localSelection.refreshRecents();
  }

  async function createCloud(options: { rebind?: boolean } = {}) {
    const input = buildCloudWorkspaceCreateInput({
      name: cloudName,
      slug: cloudSlug,
      // A Local Workspace already linked elsewhere must not reuse its id as the new
      // project's sync_id: sync_id is globally unique and still belongs to the old project.
      localWorkspaceId: linkedCloudProjectId
        ? undefined
        : local?.manifest.workspaceId,
      localWorkspaceName: local?.manifest.name,
    });
    const project = await runBusy("cloud", () =>
      workspaceConnectionService.createCloudWorkspace(
        input,
        local ?? undefined,
        options,
      ),
    );
    if (!project) return;
    setCloudProject(project);
    setLinkedCloudProjectId(local ? project.id : null);
    if (local)
      setLocalRegistry(await workspaceConnectionService.readRegistry(local));
    if (local) await localSelection.refreshRecents();
    await mutationActions.invalidateCloudList();
    mutationActions.cancelForce();
  }

  async function claimLegacy() {
    if (!claimRef.trim() || !claimOwnerUserId) {
      setError("Hãy chọn tác giả và nhập project id/slug cần gán.");
      return;
    }
    const project = await runBusy("claim", () =>
      workspaceConnectionService.claimLegacyCloudWorkspace(
        claimRef.trim(),
        claimOwnerUserId,
        local ?? undefined,
      ),
    );
    if (!project) return;
    setCloudProject(project);
    setLinkedCloudProjectId(local ? project.id : null);
    if (local)
      setLocalRegistry(await workspaceConnectionService.readRegistry(local));
    if (local) await localSelection.refreshRecents();
    await mutationActions.invalidateCloudList();
    mutationActions.cancelForce();
  }

  const linkState = {
    localWorkspaceId: local?.manifest.workspaceId ?? null,
    cloudProjectId: cloudProject?.id ?? null,
    linkedCloudProjectId,
  };
  const mode = resolveWorkspaceMode(linkState);
  const canPreviewSync = canPreviewWorkspaceSync(linkState);
  const mutationActions = useWorkspaceSyncMutationActions({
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
    refreshRecents: localSelection.refreshRecents,
    retryCredentialSync: transferCurrentCredentials,
  });

  return {
    local,
    recents,
    rememberedLocal,
    localSupported: workspaceConnectionService.supportsLocalWorkspace(),
    session,
    sessionReady,
    cloudProjects: cloudQuery.data ?? [],
    ownerlessProjects,
    cloudLoading: ownership.canAssignOwners
      ? ownership.adminProjectsLoading
      : cloudQuery.isFetching,
    cloudProject,
    linkedCloudProjectId,
    localRegistry,
    localRestoreIssue: restoreIssue,
    canPreviewSync,
    mode,
    direction,
    preparation,
    conflicts,
    selectedConflictId,
    conflictDraft,
    mergedContent,
    execution,
    credentialSyncIssue,
    credentialSyncBusy,
    syncProgress,
    resolutionResult,
    ...ownership,
    busy,
    error:
      error ||
      (cloudQuery.error ? errorMessage(cloudQuery.error) : "") ||
      (ownership.error ? errorMessage(ownership.error) : ""),
    form,
    actions: {
      chooseLocalWorkspace,
      openRecent,
      signOut,
      selectCloud,
      bindCloud,
      setDirection: (value: SyncDirection) => {
        setDirection(value);
        mutationActions.cancelForce();
      },
      createCloud,
      claimLegacy,
      preview: mutationActions.preview,
      previewForce: mutationActions.previewForce,
      cancelForce: mutationActions.cancelForce,
      execute: mutationActions.execute,
      reviewConflict: mutationActions.reviewConflict,
      resolveConflict: mutationActions.resolveConflict,
      setMergedContent,
      retryCommit: mutationActions.retryCommit,
      retryCredentialSync: transferCurrentCredentials,
    },
  };
}

const errorMessage = (value: unknown): string =>
  value instanceof Error ? value.message : "Workspace sync thất bại.";
