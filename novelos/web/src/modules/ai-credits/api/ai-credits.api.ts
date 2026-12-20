import { authenticatedApiRequest } from "@/modules/auth/infrastructure/auth.gateway";
import type { AiCreditAccount, AiCreditPackage, AiCreditPayment, AiExecutionMode, AiPlatformStatus, AiProjectCredentialStatus, AiProvider } from "@/modules/ai-credits/domain/ai-credits.types";

const aiPath = "/ai";
export function getAiCreditPackages() { return authenticatedApiRequest<AiCreditPackage[]>(`${aiPath}/credit-packages`); }
export function getAiPlatformStatus() { return authenticatedApiRequest<AiPlatformStatus>(`${aiPath}/platform-status`); }
export function getAiCreditAccount() { return authenticatedApiRequest<AiCreditAccount>(`${aiPath}/credits`); }
export function acceptAiPlatformTerms(termsVersion: string) { return authenticatedApiRequest(`${aiPath}/platform-terms/accept`, { method: "POST", body: JSON.stringify({ accepted: true, termsVersion }) }); }
export function createAiCreditPayment(packageId: string) { return authenticatedApiRequest<AiCreditPayment>(`${aiPath}/credit-payments`, { method: "POST", body: JSON.stringify({ packageId }) }); }
export function submitAiCreditPayment(orderCode: string) { return authenticatedApiRequest<AiCreditPayment>(`${aiPath}/credit-payments/${encodeURIComponent(orderCode)}/submit`, { method: "POST" }); }
export function executeAi(input: { apiKey?: string; context?: string; history?: string; endpoint?: string; message: string; mode: AiExecutionMode; model: string; platformTermsAccepted: boolean; projectId?: string; provider: AiProvider; requestId: string }) {
  return authenticatedApiRequest<{ content: string; debitCredits: number; estimatedCredits: number; mode: AiExecutionMode; model: string; provider: AiProvider }>(`${aiPath}/execute`, { method: "POST", body: JSON.stringify(input) });
}
export function getAiProjectCredentialStatus(projectId: string) { return authenticatedApiRequest<AiProjectCredentialStatus>(`${aiPath}/projects/${encodeURIComponent(projectId)}/credentials`); }
export function saveAiProjectCredential(projectId: string, provider: "openai" | "anthropic", apiKey: string) { return authenticatedApiRequest<{ projectId: string; provider: string; configured: boolean }>(`${aiPath}/projects/${encodeURIComponent(projectId)}/credentials/${provider}`, { method: "PUT", body: JSON.stringify({ apiKey }) }); }
export function deleteAiProjectCredential(projectId: string, provider: "openai" | "anthropic") { return authenticatedApiRequest<{ projectId: string; provider: string; deleted: boolean }>(`${aiPath}/projects/${encodeURIComponent(projectId)}/credentials/${provider}`, { method: "DELETE" }); }
