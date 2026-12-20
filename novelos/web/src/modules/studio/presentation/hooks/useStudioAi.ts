import { useEffect, useMemo, useState } from "react";
import type { AuthoringProvider } from "@/modules/authoring/domain/authoring.types";
import { aiCredentialsService } from "@/modules/authoring/services/ai-credentials.service";
import type { ProjectDashboard } from "@/modules/studio/domain/studio.types";
import type { StudioRow } from "@/modules/studio/domain/studio.view-types";

export function useStudioAi(projectId: string, data: ProjectDashboard | null) {
  const [credentialRevision, setCredentialRevision] = useState(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const refresh = () => setCredentialRevision((value) => value + 1);
    window.addEventListener(aiCredentialsService.changedEvent, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener(aiCredentialsService.changedEvent, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [projectId]);

  const provider = useMemo<AuthoringProvider>(() => {
    const config = (data?.config ?? {}) as StudioRow;
    const ai = (config.ai && typeof config.ai === "object" ? config.ai : {}) as StudioRow;
    const value = String(ai.defaultProvider ?? data?.ollama.provider ?? "ollama");
    return value === "openai" || value === "anthropic" ? value : "ollama";
  }, [data]);

  const apiKey = useMemo(
    () => aiCredentialsService.apiKey(projectId, provider),
    [credentialRevision, projectId, provider],
  );

  const ready = provider === "ollama"
    ? Boolean(data?.ollama.available && data.ollama.modelInstalled)
    : Boolean(apiKey);

  return { provider, apiKey, ready };
}
