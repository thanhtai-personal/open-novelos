export function canAssignWorkspaceOwner(role) {
  return role === "admin";
}

export function listOwnerlessWorkspaceProjects(projects) {
  return projects.filter((project) => project.ownerUserId === null);
}
