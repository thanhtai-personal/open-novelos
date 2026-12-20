import {
  archiveAdminCreativeResource,
  listAdminCreativeResources,
} from "@/modules/admin-skills/api/admin-creative-resource.api";

export const adminCreativeResourceService = {
  archive: archiveAdminCreativeResource,
  list: listAdminCreativeResources,
} as const;
