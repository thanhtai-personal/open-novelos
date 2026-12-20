import { orderWorkspaceRestoreCandidates } from "./workspace-restore-policy.mjs";

export async function restoreWorkspaceSession(input) {
  const candidates = orderWorkspaceRestoreCandidates(
    input.recents,
    input.requestedCloudProjectId,
    input.requestedLocalWorkspaceId,
    input.activeLocalWorkspaceId,
  );
  let issue = null;
  for (const recent of candidates) {
    let handle;
    try {
      handle = await input.loadHandle(recent.workspaceId);
    } catch {
      issue ??= restoreIssue("WORKSPACE_UNAVAILABLE", recent);
      continue;
    }
    if (!handle) {
      issue ??= restoreIssue("HANDLE_MISSING", recent);
      continue;
    }

    try {
      if (!(await input.hasReadWritePermission(handle))) {
        issue ??= restoreIssue("PERMISSION_REQUIRED", recent);
        continue;
      }
      const workspace = await input.openWorkspace(handle, recent.workspaceId);
      const registry = await input.readRegistry(handle);
      if (
        input.requestedCloudProjectId &&
        registry.remoteProjectId !== input.requestedCloudProjectId
      ) continue;
      if (registry.remoteProjectId) {
        try {
          await input.rememberCloudProject(
            workspace.manifest.workspaceId,
            registry.remoteProjectId,
          );
        } catch {
          // Metadata improves the next restore, but must not invalidate this one.
        }
      }
      return { workspace, registry, issue: null };
    } catch {
      issue ??= restoreIssue("WORKSPACE_UNAVAILABLE", recent);
    }
  }
  return { workspace: null, registry: null, issue };
}

function restoreIssue(code, recent) {
  return {
    code,
    workspaceId: recent.workspaceId,
    name: recent.name,
  };
}
