/** Client-side filters apply to the admin registry returned by its existing API. */
export function filterAdminProjects(projects, { query = "", ownership = "all", status = "all" } = {}) {
  const term = query.trim().toLocaleLowerCase();
  return projects.filter((project) => {
    if (ownership === "ownerless" && project.ownerUserId !== null) return false;
    if (ownership === "owned" && project.ownerUserId === null) return false;
    if (status !== "all" && project.status !== status) return false;
    if (!term) return true;
    return [project.id, project.name, project.slug, project.ownerDisplayName, project.ownerEmail, project.ownerUserId]
      .some((value) => String(value ?? "").toLocaleLowerCase().includes(term));
  });
}

export function getOwnershipAction(project) {
  return project.ownerUserId === null ? "assign" : "request-transfer";
}

export function pendingOwnerTransferFor(projectId, requests) {
  return requests.find((request) => request.projectId === projectId && request.status === "PENDING");
}
