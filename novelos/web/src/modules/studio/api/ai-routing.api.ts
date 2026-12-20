import { getAiRoutingSettings, saveAiRoutingSettings } from "@/modules/studio/infrastructure/ai-routing.functions";

export const aiRoutingApi = { getAiRoutingSettings, saveAiRoutingSettings } as const;
