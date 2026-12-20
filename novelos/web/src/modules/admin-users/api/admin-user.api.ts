import {
  listAuthorAccessRequests,
  listAllManagedUsers,
  listManagedUsers,
  reviewAuthorAccessRequest,
  updateManagedUserRole,
  createTestUser,
} from "@/modules/admin-users/infrastructure/admin-user.gateway";

export const adminUserApi = {
  listAuthorAccessRequests,
  listAllManagedUsers,
  listManagedUsers,
  reviewAuthorAccessRequest,
  updateManagedUserRole,
  createTestUser,
} as const;
