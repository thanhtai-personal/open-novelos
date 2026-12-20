export type PromotionStatus = "NOT_REQUESTED" | "CANDIDATE" | "APPROVED_FOR_SYSTEM" | "REJECTED";

export type AdminSkill = {
  id: string; projectId: string | null; project: { id: string; name: string; slug: string; owner_user_id?: string | null } | null; slug: string; name: string; description: string; category: string; status: "ACTIVE" | "DRAFT" | "DEPRECATED" | "ARCHIVED"; version: number; instructionMd?: string; indexing: Record<string, unknown>; tags: string[]; priority: number; sourceRef: string | null; sourceHash: string | null; createdByType: "SYNC" | "USER" | "GPT" | "ADMIN_PROMOTION"; promotionStatus: PromotionStatus; createdAt: string; updatedAt: string; usageCount: number; projectsUsingCount: number; approvalCount: number; rejectionCount: number;
};

export type AdminSkillDetail = {
  skill: AdminSkill; versions: AdminSkill[]; credential: { id: string; label: string | null; openId: string; tokenPrefix: string; } | null; systemCollision: { id: string; version: number; sourceRef: string | null; } | null; promotionNotes: Array<{ action: string; actor_id: string; metadata: { note?: string | null }; created_at: string; }>;
};

export type AdminSkillFilters = { projectId: string; ownerUserId: string; category: string; language: string; genre: string; runtimeStage: string; status: string; promotionStatus: string; createdByType: string; updatedFrom: string; updatedTo: string; };
export type PromotionPackage = { skillId: string; suggestedDestination: string; collision: { id: string; version: number; sourceRef: string | null } | null; files: Record<string, string>; note: string; };

export function adminSkillMetadataList(skill: AdminSkill, key: string): string[] {
  const value = skill.indexing[key];
  return Array.isArray(value) ? value.map(String).filter(Boolean) : [];
}
