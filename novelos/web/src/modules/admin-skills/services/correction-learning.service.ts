import {
  createSkillSynthesisRun,
  getCorrectionExperience,
  getSkillSynthesisRun,
  listCorrectionExperiences,
  listSkillSynthesisProposals,
  reviewSkillSynthesisProposal,
} from "@/modules/admin-skills/api/correction-learning.api";

export const correctionLearningService = {
  createRun: createSkillSynthesisRun,
  experienceDetail: getCorrectionExperience,
  getRun: getSkillSynthesisRun,
  listExperiences: listCorrectionExperiences,
  listProposals: listSkillSynthesisProposals,
  reviewProposal: reviewSkillSynthesisProposal,
} as const;
