import { authenticatedApiRequest } from "@/modules/auth/infrastructure/auth.gateway";
import type {
  AdminSkill,
  AdminSkillDetail,
  AdminSkillFilters,
  PromotionPackage,
  PromotionStatus,
} from "@/modules/admin-skills/domain/admin-skill.types";

function filterQuery(filters: AdminSkillFilters) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) query.set(key, value);
  return query.size ? `?${query.toString()}` : "";
}

function normalizeSkillList(rows: AdminSkill[] | null): AdminSkill[] {
  return rows ?? [];
}

export async function listAdminSkills(filters: AdminSkillFilters): Promise<AdminSkill[]> {
  const rows = await authenticatedApiRequest<AdminSkill[] | null>(
    `/admin/skills${filterQuery(filters)}`,
  );
  return normalizeSkillList(rows);
}

export function getAdminSkill(skillId: string): Promise<AdminSkillDetail> {
  return authenticatedApiRequest<AdminSkillDetail>(`/admin/skills/${encodeURIComponent(skillId)}`);
}

export async function listVisibleSkills(filters: AdminSkillFilters): Promise<AdminSkill[]> {
  const rows = await authenticatedApiRequest<AdminSkill[] | null>(
    `/skills${filterQuery(filters)}`,
  );
  return normalizeSkillList(rows);
}

export function getVisibleSkill(skillId: string): Promise<AdminSkillDetail> {
  return authenticatedApiRequest<AdminSkillDetail>(`/skills/${encodeURIComponent(skillId)}`);
}

export function reviewAdminSkill(skillId: string, decision: Exclude<PromotionStatus, "NOT_REQUESTED">, note?: string): Promise<AdminSkill> {
  return authenticatedApiRequest<AdminSkill>(`/admin/skills/${encodeURIComponent(skillId)}/promotion-review`, { method: "POST", body: JSON.stringify({ decision, note }) });
}

export function archiveAdminSkill(skillId: string): Promise<AdminSkill> {
  return authenticatedApiRequest<AdminSkill>(`/admin/skills/${encodeURIComponent(skillId)}/archive`, { method: "POST", body: "{}" });
}

export function archiveVisibleSkill(skillId: string): Promise<AdminSkill> {
  return authenticatedApiRequest<AdminSkill>(`/skills/${encodeURIComponent(skillId)}/archive`, { method: "POST", body: "{}" });
}

export function getPromotionPackage(skillId: string): Promise<PromotionPackage> {
  return authenticatedApiRequest<PromotionPackage>(`/admin/skills/${encodeURIComponent(skillId)}/promotion-package`);
}
