/** Pending author requests are a server-wide list, not a paginated users view. */
export function isManagedUserOnPage(userId, users) {
  return users.some((user) => user.id === userId);
}

export function formatPendingIdentity(request, knownUser) {
  return knownUser?.display_name || knownUser?.username || knownUser?.email || request.userId;
}
