import {
  getAiSupporterLearningPreference,
  updateAiSupporterLearningPreference,
} from "@/modules/studio/api/ai-supporter-learning.api";
import { authoringService } from "@/modules/authoring/services/authoring.service";

export const aiSupporterLearningService = {
  preference(projectId: string) {
    return getAiSupporterLearningPreference(projectId);
  },
  updatePreference(projectId: string, enabled: boolean) {
    return updateAiSupporterLearningPreference(projectId, enabled);
  },
  discardPendingExperiences(localProjectId: string) {
    return authoringService.discardPendingCorrectionExperiences(localProjectId);
  },
};
