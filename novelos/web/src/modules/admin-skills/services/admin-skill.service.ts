import { adminSkillApi } from "@/modules/admin-skills/api/admin-skill.api";

export const adminSkillService = {
  archive: adminSkillApi.archive,
  archiveVisible: adminSkillApi.archiveVisible,
  detail: adminSkillApi.detail,
  detailVisible: adminSkillApi.detailVisible,
  list: adminSkillApi.list,
  listVisible: adminSkillApi.listVisible,
  promotionPackage: adminSkillApi.promotionPackage,
  review: adminSkillApi.review,
} as const;
