export type ManagedUserRole = "reader" | "editor" | "admin";
export type RegistrationSite = "novelos" | "demo_story" | "unknown";
export const MANAGED_USERS_PAGE_SIZE = 25;

export type ManagedUser = {
  id: string;
  email: string | null;
  username?: string | null;
  is_test_account?: boolean;
  display_name: string | null;
  registration_site: RegistrationSite;
  role: ManagedUserRole;
  status: string;
  last_login_at: string | null;
};

export type CreateTestUserInput = { username: string; password: string; displayName?: string };

export type ManagedUsersPage = {
  items: ManagedUser[];
  page: number;
  pageSize: number;
  total: number;
};

export type AuthorAccessRequest = {
  id: string;
  userId: string;
  requestedRole: "editor";
  status: "PENDING" | "APPROVED" | "REJECTED";
  requestedAt: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
};
