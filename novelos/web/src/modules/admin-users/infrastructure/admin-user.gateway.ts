import type {
  AuthorAccessRequest,
  ManagedUser,
  ManagedUsersPage,
  ManagedUserRole,
  CreateTestUserInput,
} from "@/modules/admin-users/domain/admin-user.types";
import { authenticatedApiRequest } from "@/modules/auth/infrastructure/auth.gateway";

function normalizeManagedUsersPage(
  page: ManagedUsersPage | null,
  requestedPage: number,
  requestedPageSize: number,
): ManagedUsersPage {
  return {
    items: page?.items ?? [],
    page: page?.page ?? requestedPage,
    pageSize: page?.pageSize ?? requestedPageSize,
    total: page?.total ?? 0,
  };
}

export async function listManagedUsers(
  page: number,
  pageSize: number,
): Promise<ManagedUsersPage> {
  const query = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
  const response = await authenticatedApiRequest<ManagedUsersPage | null>(
    `/admin/users?${query}`,
  );
  return normalizeManagedUsersPage(response, page, pageSize);
}

export function createTestUser(input: CreateTestUserInput): Promise<{ id: string; username: string; role: "reader" }> {
  return authenticatedApiRequest("/admin/users/test", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function listAllManagedUsers(): Promise<ManagedUser[]> {
  const pageSize = 100;
  const users: ManagedUser[] = [];
  let page = 1;
  let totalPages = 1;
  do {
    const result = await listManagedUsers(page, pageSize);
    users.push(...result.items);
    totalPages = Math.ceil(result.total / result.pageSize);
    page += 1;
  } while (page <= totalPages);
  return users;
}

export function listAuthorAccessRequests(): Promise<AuthorAccessRequest[]> {
  return authenticatedApiRequest<AuthorAccessRequest[]>(
    "/admin/author-access-requests",
  );
}

export function updateManagedUserRole(
  userId: string,
  role: ManagedUserRole,
): Promise<ManagedUser> {
  return authenticatedApiRequest<ManagedUser>(
    `/admin/users/${encodeURIComponent(userId)}/role`,
    { method: "PATCH", body: JSON.stringify({ role }) },
  );
}

export function reviewAuthorAccessRequest(
  requestId: string,
  decision: "APPROVED" | "REJECTED",
): Promise<AuthorAccessRequest> {
  return authenticatedApiRequest<AuthorAccessRequest>(
    `/admin/author-access-requests/${encodeURIComponent(requestId)}/review`,
    { method: "POST", body: JSON.stringify({ decision }) },
  );
}
