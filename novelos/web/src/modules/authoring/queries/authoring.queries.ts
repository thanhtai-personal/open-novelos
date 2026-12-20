import { queryOptions } from "@tanstack/react-query";
import { authoringService } from "@/modules/authoring/services/authoring.service";
import {
  isAuthoringWorkspaceQueryEnabled,
  shouldRetryAuthoringWorkspaceQuery,
} from "@/modules/authoring/queries/authoring-query-policy.mjs";

export const authoringQueryKeys = {
  all: ["authoring"] as const,
  workspace: (projectId: string, chapter?: number) => [...authoringQueryKeys.all, "workspace", projectId, chapter ?? "default"] as const,
  aiSettings: (projectId: string) => [...authoringQueryKeys.all, "ai-settings", projectId] as const,
  versions: (projectId: string, chapter: number) => [...authoringQueryKeys.all, "versions", projectId, chapter] as const,
  scenePlan: (projectId: string, chapter: number) => [...authoringQueryKeys.all, "scene-plan", projectId, chapter] as const,
};

export function authoringWorkspaceQuery(projectId: string, chapter?: number) {
  return queryOptions({
    queryKey: authoringQueryKeys.workspace(projectId, chapter),
    queryFn: () => authoringService.workspace(projectId, chapter),
    enabled: isAuthoringWorkspaceQueryEnabled(projectId, chapter),
    retry: shouldRetryAuthoringWorkspaceQuery,
  });
}

export function authoringAiSettingsQuery(projectId: string) {
  return queryOptions({
    queryKey: authoringQueryKeys.aiSettings(projectId),
    queryFn: () => authoringService.aiSettings(projectId),
    enabled: Boolean(projectId),
    staleTime: 30_000,
  });
}

export function chapterContentVersionsQuery(projectId: string, chapter: number) {
  return queryOptions({
    queryKey: authoringQueryKeys.versions(projectId, chapter),
    queryFn: () => authoringService.contentVersions(projectId, chapter),
    enabled: Boolean(projectId && chapter),
  });
}


export function chapterScenePlanQuery(projectId: string, chapter: number) {
  return queryOptions({
    queryKey: authoringQueryKeys.scenePlan(projectId, chapter),
    queryFn: () => authoringService.scenePlan(projectId, chapter),
    enabled: Boolean(projectId && chapter),
  });
}
