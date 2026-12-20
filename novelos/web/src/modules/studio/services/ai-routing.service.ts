import type { AiRoutingMap } from "@/modules/studio/domain/ai-routing";
import { aiRoutingApi } from "@/modules/studio/api/ai-routing.api";

export const aiRoutingService = {
  get(projectId: string) {
    return aiRoutingApi.getAiRoutingSettings({ data: { projectId } });
  },
  save(projectId: string, baseUrl: string, routes: AiRoutingMap) {
    return aiRoutingApi.saveAiRoutingSettings({ data: { projectId, baseUrl, routes } });
  },
};
