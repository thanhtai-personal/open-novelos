import type { AiLocalCredentials, AuthoringProvider } from "@/modules/authoring/domain/authoring.types";
import { aiCredentialsApi } from "@/modules/authoring/api/ai-credentials.api";

export const aiCredentialsService = {
  changedEvent: aiCredentialsApi.changedEvent,
  empty: aiCredentialsApi.emptyLocalAiCredentials,
  read(projectId: string) {
    return aiCredentialsApi.readLocalAiCredentials(projectId);
  },
  apiKey(projectId: string, provider: AuthoringProvider) {
    return aiCredentialsApi.localApiKeyForProvider(aiCredentialsApi.readLocalAiCredentials(projectId), provider);
  },
  keyFrom(credentials: AiLocalCredentials, provider: AuthoringProvider) {
    return aiCredentialsApi.localApiKeyForProvider(credentials, provider);
  },
  save(projectId: string, credentials: AiLocalCredentials) {
    aiCredentialsApi.saveLocalAiCredentials(projectId, credentials);
  },
  clear(projectId: string, provider: Exclude<AuthoringProvider, "ollama">) {
    aiCredentialsApi.clearLocalAiCredential(projectId, provider);
  },
  applyProviderState(providers: Parameters<typeof aiCredentialsApi.applyLocalCredentialState>[0], credentials: AiLocalCredentials) {
    return aiCredentialsApi.applyLocalCredentialState(providers, credentials);
  },
};
