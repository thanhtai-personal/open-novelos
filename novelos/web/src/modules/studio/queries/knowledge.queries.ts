import { queryOptions } from "@tanstack/react-query";
import { knowledgeService } from "@/modules/studio/services/knowledge.service";

export const knowledgeQueryKeys = {
  all: ["knowledge"] as const,
  templates: (projectId: string) => [...knowledgeQueryKeys.all, "templates", projectId] as const,
  search: (projectId: string, query: string, categories: readonly string[]) => [...knowledgeQueryKeys.all, "search", projectId, query, ...categories] as const,
};

export function knowledgeTemplatesQuery(projectId: string) {
  return queryOptions({
    queryKey: knowledgeQueryKeys.templates(projectId),
    queryFn: () => knowledgeService.templates(projectId),
    enabled: Boolean(projectId),
    staleTime: 30_000,
  });
}

export function knowledgeSearchQuery(projectId: string, query: string, categories: string[] = []) {
  return queryOptions({
    queryKey: knowledgeQueryKeys.search(projectId, query, categories),
    queryFn: () => knowledgeService.search(projectId, { query, categories, limit: 50 }),
    enabled: Boolean(projectId && query.trim()),
    staleTime: 10_000,
  });
}
