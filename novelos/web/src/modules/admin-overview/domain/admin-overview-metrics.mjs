/** Unknown/unavailable data must remain undefined, never appear as a real zero. */
export function countPendingAccessRequests(requests) {
  return requests?.filter((request) => request.status === "PENDING").length;
}

export function countOwnerlessProjects(projects) {
  return projects?.filter((project) => project.ownerUserId === null).length;
}

export function countPendingTransfers(requests) {
  return requests?.filter((request) => request.status === "PENDING").length;
}

export function countManagedUsers(page) {
  return page?.total;
}
