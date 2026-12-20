import {
  AI_CREDENTIALS_CHANGED_EVENT,
  applyLocalCredentialState,
  clearLocalAiCredential,
  emptyLocalAiCredentials,
  localApiKeyForProvider,
  readLocalAiCredentials,
  saveLocalAiCredentials,
} from "@/modules/authoring/infrastructure/ai-local-storage";

export const aiCredentialsApi = {
  changedEvent: AI_CREDENTIALS_CHANGED_EVENT,
  applyLocalCredentialState,
  clearLocalAiCredential,
  emptyLocalAiCredentials,
  localApiKeyForProvider,
  readLocalAiCredentials,
  saveLocalAiCredentials,
} as const;
