import { adminUserApi } from "@/modules/admin-users/api/admin-user.api";

export const adminUserService = {
  listAuthorAccessRequests: adminUserApi.listAuthorAccessRequests,
  listAllManagedUsers: adminUserApi.listAllManagedUsers,
  listManagedUsers: adminUserApi.listManagedUsers,
  reviewAuthorAccessRequest: adminUserApi.reviewAuthorAccessRequest,
  updateManagedUserRole: adminUserApi.updateManagedUserRole,
  createTestUser: adminUserApi.createTestUser,
} as const;
