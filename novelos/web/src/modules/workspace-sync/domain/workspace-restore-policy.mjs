export function orderWorkspaceRestoreCandidates(
  recents,
  requestedCloudProjectId,
  requestedLocalWorkspaceId,
  activeLocalWorkspaceId,
) {
  const newestFirst = [...recents].sort((left, right) =>
    right.savedAt.localeCompare(left.savedAt),
  );
  if (requestedLocalWorkspaceId) {
    return newestFirst.filter((workspace) => workspace.workspaceId === requestedLocalWorkspaceId);
  }
  if (!requestedCloudProjectId) return preferWorkspace(newestFirst, activeLocalWorkspaceId);

  const matching = newestFirst.filter(
    (workspace) => workspace.remoteProjectId === requestedCloudProjectId,
  );
  const notIndexedYet = newestFirst.filter(
    (workspace) => !workspace.remoteProjectId,
  );
  return preferWorkspace([...matching, ...notIndexedYet], activeLocalWorkspaceId);
}

export function rememberedWorkspaceForProject(
  recents,
  requestedCloudProjectId,
  requestedLocalWorkspaceId,
) {
  if (requestedLocalWorkspaceId) {
    return recents.find((workspace) => workspace.workspaceId === requestedLocalWorkspaceId) ?? null;
  }
  if (requestedCloudProjectId) {
    return recents.find((workspace) => workspace.remoteProjectId === requestedCloudProjectId) ?? null;
  }
  return recents[0] ?? null;
}

function preferWorkspace(rows, workspaceId) {
  if (!workspaceId) return rows;
  const preferred = rows.find((workspace) => workspace.workspaceId === workspaceId);
  return preferred
    ? [preferred, ...rows.filter((workspace) => workspace.workspaceId !== workspaceId)]
    : rows;
}
