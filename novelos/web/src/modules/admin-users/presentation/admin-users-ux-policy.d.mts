import type { AuthorAccessRequest, ManagedUser } from "../domain/admin-user.types";
export function isManagedUserOnPage(userId: string, users: readonly ManagedUser[]): boolean;
export function formatPendingIdentity(
  request: AuthorAccessRequest,
  knownUser: ManagedUser | undefined,
): string;
