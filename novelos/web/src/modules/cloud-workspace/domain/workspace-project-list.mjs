export function mergeWorkspaceProjectSources(localProjects, cloudProjects) {
  return [...localProjects, ...cloudProjects];
}
