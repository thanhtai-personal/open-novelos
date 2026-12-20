import { useEffect, useState } from "react";
import type { RecentLocalWorkspace, SyncRegistry } from "@/modules/workspace-sync/domain/workspace-sync.types";
import type { WorkspaceRestoreIssue } from "@/modules/workspace-sync/domain/workspace-session-restore.mjs";
import { workspaceConnectionService } from "@/modules/workspace-sync/services/workspace-connection.service";
import { rememberedWorkspaceForProject } from "@/modules/workspace-sync/domain/workspace-restore-policy.mjs";

type LocalWorkspace = Awaited<
  ReturnType<typeof workspaceConnectionService.chooseLocalWorkspace>
>;

export function useWorkspaceLocalSelection(requestedCloudProjectId?: string, requestedLocalWorkspaceId?: string) {
  const [local, setLocal] = useState<LocalWorkspace | null>(null);
  const [recents, setRecents] = useState<RecentLocalWorkspace[]>([]);
  const [localRegistry, setLocalRegistry] = useState<SyncRegistry | null>(null);
  const [linkedCloudProjectId, setLinkedCloudProjectId] = useState<string | null>(null);
  const [restoreIssue, setRestoreIssue] = useState<WorkspaceRestoreIssue | null>(null);

  useEffect(() => {
    let active = true;
    void workspaceConnectionService.restoreRecentLocalWorkspace(requestedCloudProjectId, requestedLocalWorkspaceId)
      .then((restored) => {
        if (!active) return;
        setRecents(restored.recents);
        setRestoreIssue(restored.issue);
        if (restored.workspace && restored.registry) activate(restored.workspace, restored.registry);
      })
      .catch(() => {
        if (active) setRecents([]);
      });
    return () => { active = false; };
  }, [requestedCloudProjectId, requestedLocalWorkspaceId]);

  function activate(workspace: LocalWorkspace, registry: SyncRegistry) {
    setLocal(workspace);
    setLocalRegistry(registry);
    setLinkedCloudProjectId(registry.remoteProjectId ?? null);
    setRestoreIssue(null);
  }

  async function refreshRecents() {
    try {
      setRecents(await workspaceConnectionService.listRecentLocalWorkspaces());
    } catch {
      setRecents([]);
    }
  }

  const rememberedLocal = rememberedWorkspaceForProject(
    recents,
    requestedCloudProjectId,
    requestedLocalWorkspaceId,
  );

  return {
    local, recents, rememberedLocal, localRegistry, linkedCloudProjectId, restoreIssue,
    activate, refreshRecents, setLocalRegistry, setLinkedCloudProjectId,
  };
}
