import { transferAiCredentialToCloud } from "@/modules/workspace-sync/domain/ai-credential-transfer.mjs";
import { aiCredentialsService } from "@/modules/authoring/services/ai-credentials.service";
import { aiCreditsService } from "@/modules/ai-credits/services/ai-credits.service";

const PROVIDERS = ["openai", "anthropic"] as const;

export async function transferLocalAiCredentialsToCloud(
  localProjectId: string,
  cloudProjectId: string,
) {
  const credentials = aiCredentialsService.read(localProjectId);
  const migratedProviders: string[] = [];
  const failedProviders: string[] = [];

  for (const provider of PROVIDERS) {
    const apiKey = aiCredentialsService.keyFrom(credentials, provider);
    if (!apiKey) continue;
    const result = await transferAiCredentialToCloud({
      apiKey,
      saveCloud: (key) => aiCreditsService.saveProjectCredential(cloudProjectId, provider, key),
      clearLocal: () => aiCredentialsService.clear(localProjectId, provider),
    });
    if (result === "migrated") migratedProviders.push(provider);
    if (result === "failed" || result === "cloud-saved-local-retained") {
      failedProviders.push(provider);
    }
  }

  return { failedProviders, migratedProviders };
}
