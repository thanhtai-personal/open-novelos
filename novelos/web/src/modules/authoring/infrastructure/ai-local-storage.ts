import type {
  AiLocalCredentials,
  AiProviderOption,
  AuthoringProvider,
} from "@/modules/authoring/domain/authoring.types";
import { BROWSER_SENSITIVE_STORAGE_PREFIXES } from "@/shared/security/browser-sensitive-storage";

const STORAGE_PREFIX = BROWSER_SENSITIVE_STORAGE_PREFIXES[0].slice(0, -1);
export const AI_CREDENTIALS_CHANGED_EVENT = "novelos:ai-credentials-changed";

function storageKey(projectId: string) {
  return `${STORAGE_PREFIX}:${projectId}`;
}

export function emptyLocalAiCredentials(): AiLocalCredentials {
  return { openaiApiKey: "", anthropicApiKey: "" };
}

export function readLocalAiCredentials(projectId: string): AiLocalCredentials {
  if (typeof window === "undefined" || !projectId)
    return emptyLocalAiCredentials();
  try {
    const raw = window.sessionStorage.getItem(storageKey(projectId));
    if (!raw) return emptyLocalAiCredentials();
    const parsed = JSON.parse(raw) as Partial<AiLocalCredentials>;
    return {
      openaiApiKey: String(parsed.openaiApiKey ?? ""),
      anthropicApiKey: String(parsed.anthropicApiKey ?? ""),
    };
  } catch {
    return emptyLocalAiCredentials();
  }
}

export function saveLocalAiCredentials(
  projectId: string,
  credentials: AiLocalCredentials,
) {
  if (typeof window === "undefined" || !projectId) return;
  const normalized: AiLocalCredentials = {
    openaiApiKey: credentials.openaiApiKey.trim(),
    anthropicApiKey: credentials.anthropicApiKey.trim(),
  };
  window.sessionStorage.setItem(
    storageKey(projectId),
    JSON.stringify(normalized),
  );
  window.dispatchEvent(
    new CustomEvent(AI_CREDENTIALS_CHANGED_EVENT, { detail: { projectId } }),
  );
}

export function clearLocalAiCredential(
  projectId: string,
  provider: Exclude<AuthoringProvider, "ollama">,
) {
  const current = readLocalAiCredentials(projectId);
  if (provider === "openai") current.openaiApiKey = "";
  else current.anthropicApiKey = "";
  saveLocalAiCredentials(projectId, current);
  return current;
}

export function localApiKeyForProvider(
  credentials: AiLocalCredentials,
  provider: AuthoringProvider,
) {
  if (provider === "openai") return credentials.openaiApiKey.trim();
  if (provider === "anthropic") return credentials.anthropicApiKey.trim();
  return "";
}

export function applyLocalCredentialState(
  providers: AiProviderOption[],
  credentials: AiLocalCredentials,
) {
  return providers.map((row) => {
    if (row.id === "ollama") return row;
    const configured = Boolean(localApiKeyForProvider(credentials, row.id));
    return { ...row, configured, available: configured };
  });
}
