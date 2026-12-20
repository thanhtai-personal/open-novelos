import { authenticatedApiRequest } from '@/modules/auth/infrastructure/auth.gateway';

export type AiSupporterLearningPreference = {
  enabled: boolean;
  updatedAt: string | null;
};

export function getAiSupporterLearningPreference(projectId: string) {
  return authenticatedApiRequest<AiSupporterLearningPreference>(
    `/projects/${encodeURIComponent(projectId)}/ai-supporter-learning`,
  );
}

export function updateAiSupporterLearningPreference(
  projectId: string,
  enabled: boolean,
) {
  return authenticatedApiRequest<AiSupporterLearningPreference>(
    `/projects/${encodeURIComponent(projectId)}/ai-supporter-learning`,
    { method: 'PUT', body: JSON.stringify({ enabled }) },
  );
}
