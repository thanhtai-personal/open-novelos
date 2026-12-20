import { authenticatedApiRequest } from "@/modules/auth/infrastructure/auth.gateway";
import type {
  CorrectionExperienceDetail,
  CorrectionExperienceFilters,
  CorrectionExperiencePage,
  CreateSkillSynthesisRunInput,
  SkillSynthesisProposal,
  SkillSynthesisRun,
} from "@/modules/admin-skills/domain/correction-learning.types";

function experienceQuery(filters: CorrectionExperienceFilters) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== "" && value != null) query.set(key, String(value));
  }
  return `?${query.toString()}`;
}

export function listCorrectionExperiences(
  filters: CorrectionExperienceFilters,
) {
  return authenticatedApiRequest<CorrectionExperiencePage>(
    `/admin/correction-experiences${experienceQuery(filters)}`,
  );
}

export function getCorrectionExperience(experienceId: string) {
  return authenticatedApiRequest<CorrectionExperienceDetail>(
    `/admin/correction-experiences/${encodeURIComponent(experienceId)}`,
  );
}

export function createSkillSynthesisRun(input: CreateSkillSynthesisRunInput) {
  return authenticatedApiRequest<SkillSynthesisRun>(
    "/admin/correction-learning/synthesis-runs",
    { method: "POST", body: JSON.stringify(input) },
  );
}

export function getSkillSynthesisRun(runId: string) {
  return authenticatedApiRequest<SkillSynthesisRun>(
    `/admin/correction-learning/synthesis-runs/${encodeURIComponent(runId)}`,
  );
}

export function listSkillSynthesisProposals(runId: string) {
  return authenticatedApiRequest<SkillSynthesisProposal[]>(
    `/admin/correction-learning/synthesis-runs/${encodeURIComponent(runId)}/proposals`,
  );
}

export function reviewSkillSynthesisProposal(
  proposalId: string,
  decision: "APPROVE" | "REJECT",
  note?: string,
) {
  return authenticatedApiRequest<SkillSynthesisProposal>(
    `/admin/correction-learning/proposals/${encodeURIComponent(proposalId)}/review`,
    {
      method: "POST",
      body: JSON.stringify({
        decision,
        ...(note?.trim() ? { note: note.trim() } : {}),
      }),
    },
  );
}
