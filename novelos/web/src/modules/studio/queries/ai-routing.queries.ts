import { queryOptions } from "@tanstack/react-query";
import { aiRoutingService } from "@/modules/studio/services/ai-routing.service";

export const aiRoutingQueryKeys = {
  all: ["ai-routing"] as const,
  settings: (projectId: string) => [...aiRoutingQueryKeys.all, projectId] as const,
};

export function aiRoutingQuery(projectId: string) {
  return queryOptions({
    queryKey: aiRoutingQueryKeys.settings(projectId),
    queryFn: () => aiRoutingService.get(projectId),
    enabled: Boolean(projectId),
    staleTime: 30_000,
  });
}
