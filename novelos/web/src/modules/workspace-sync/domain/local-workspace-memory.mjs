const ACTIVE_LOCAL_WORKSPACE_KEY = "novelos.active-local-workspace.v1";

export function rememberActiveLocalWorkspace(storage, workspace) {
  try {
    storage.setItem(ACTIVE_LOCAL_WORKSPACE_KEY, JSON.stringify({
      workspaceId: workspace.workspaceId,
      name: workspace.name,
      savedAt: workspace.savedAt,
    }));
  } catch {
    // IndexedDB remains the source for the handle when localStorage is unavailable.
  }
}

export function readActiveLocalWorkspace(storage) {
  try {
    const raw = storage.getItem(ACTIVE_LOCAL_WORKSPACE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (
      !value ||
      typeof value !== "object" ||
      typeof value.workspaceId !== "string" ||
      typeof value.name !== "string" ||
      typeof value.savedAt !== "string"
    ) {
      return null;
    }
    return {
      workspaceId: value.workspaceId,
      name: value.name,
      savedAt: value.savedAt,
    };
  } catch {
    return null;
  }
}

export function includeActiveLocalWorkspace(recents, active) {
  if (!active || recents.some((row) => row.workspaceId === active.workspaceId)) {
    return recents;
  }
  return [active, ...recents];
}
