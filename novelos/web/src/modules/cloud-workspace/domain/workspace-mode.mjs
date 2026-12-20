export function workspaceProjectHref(mode) {
  if (mode.kind === "local") {
    return `/projects/${encodeURIComponent(mode.projectId)}/write`;
  }
  if (mode.kind === "cloud") {
    return `/projects/${encodeURIComponent(mode.projectId)}`;
  }
  return cloudProjectSyncHref(mode.cloudProjectId);
}

export function isCloudProjectId(projectId) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(projectId);
}

export function cloudProjectSyncHref(cloudProjectId) {
  return `/projects/${encodeURIComponent(cloudProjectId)}?tab=sync`;
}

export function workspaceSyncBackHref(cloudProjectId) {
  return cloudProjectId
    ? `/projects/${encodeURIComponent(cloudProjectId)}`
    : "/projects";
}

export function preferredLocalProject(cloudProject, localProjects) {
  return localProjects.find((project) => project.remoteProjectId === cloudProject.id)
    ?? localProjects.find((project) => project.workspaceId === cloudProject.syncId)
    ?? localProjects.find((project) => (
      project.id === cloudProject.slug
      && (!project.remoteProjectId || project.remoteProjectId === cloudProject.id)
    ))
    ?? null;
}
