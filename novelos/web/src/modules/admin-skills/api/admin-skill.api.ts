import {
  archiveAdminSkill,
  archiveVisibleSkill,
  getAdminSkill,
  getPromotionPackage,
  getVisibleSkill,
  listAdminSkills,
  listVisibleSkills,
  reviewAdminSkill,
} from "@/modules/admin-skills/infrastructure/admin-skill.gateway";

export const adminSkillApi = {
  archive: archiveAdminSkill,
  archiveVisible: archiveVisibleSkill,
  detail: getAdminSkill,
  detailVisible: getVisibleSkill,
  list: listAdminSkills,
  listVisible: listVisibleSkills,
  promotionPackage: getPromotionPackage,
  review: reviewAdminSkill,
} as const;
