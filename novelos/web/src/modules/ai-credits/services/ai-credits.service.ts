import {
  acceptAiPlatformTerms,
  createAiCreditPayment,
  deleteAiProjectCredential,
  executeAi,
  getAiProjectCredentialStatus,
  getAiCreditAccount,
  getAiCreditPackages,
  getAiPlatformStatus,
  saveAiProjectCredential,
  submitAiCreditPayment,
} from "@/modules/ai-credits/api/ai-credits.api";
import type { AiExecutionMode, AiProvider } from "@/modules/ai-credits/domain/ai-credits.types";

export const aiCreditsService = {
  getAccount: getAiCreditAccount,
  getPackages: getAiCreditPackages,
  getPlatformStatus: getAiPlatformStatus,
  acceptTerms: acceptAiPlatformTerms,
  createPayment: createAiCreditPayment,
  submitPayment: submitAiCreditPayment,
  execute(input: {
    apiKey?: string; context?: string; history?: string; endpoint?: string; message: string;
    mode: AiExecutionMode; model: string; platformTermsAccepted: boolean;
    projectId?: string; provider: AiProvider; requestId: string;
  }) { return executeAi(input); },
  getProjectCredentialStatus: getAiProjectCredentialStatus,
  saveProjectCredential: saveAiProjectCredential,
  deleteProjectCredential: deleteAiProjectCredential,
};
