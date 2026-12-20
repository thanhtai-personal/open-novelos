import { queryOptions } from "@tanstack/react-query";
import { publishingService } from "@/modules/publishing/services/publishing.service";

export const publishingQueryKeys = {
  all: ["publishing"] as const,
  tracker: (projectId: string) => [...publishingQueryKeys.all, projectId] as const,
};

export function publishingTrackerQuery(projectId: string) {
  return queryOptions({
    queryKey: publishingQueryKeys.tracker(projectId),
    queryFn: () => publishingService.tracker(projectId),
    enabled: Boolean(projectId),
    staleTime: 10_000,
  });
}
