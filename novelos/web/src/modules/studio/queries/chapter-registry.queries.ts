import { queryOptions } from "@tanstack/react-query";
import { chapterRegistryService } from "@/modules/studio/services/chapter-registry.service";

export const chapterRegistryQueryKeys = {
  all: ["chapter-registry"] as const,
  view: (projectId: string) => [...chapterRegistryQueryKeys.all, projectId] as const,
};

export function chapterRegistryQuery(projectId: string) {
  return queryOptions({
    queryKey: chapterRegistryQueryKeys.view(projectId),
    queryFn: () => chapterRegistryService.get(projectId),
    staleTime: 2_000,
  });
}
