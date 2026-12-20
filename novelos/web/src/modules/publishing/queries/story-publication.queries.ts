import { queryOptions } from "@tanstack/react-query";
import { publishingService } from "@/modules/publishing/services/publishing.service";
import { storyPublicationService } from "@/modules/publishing/services/story-publication.service";

export const storyPublicationQueryKeys = {
  all: ["story-publication"] as const,
  settings: (projectKey: string) => ["story-publication", projectKey, "settings"] as const,
  localSnapshot: (projectId: string) => ["story-publication", projectId, "local-snapshot"] as const,
  approvedPages: (projectId: string) => ["story-publication", projectId, "approved-page"] as const,
  approvedPage: (projectId: string, page: number) => ["story-publication", projectId, "approved-page", page] as const,
};

export function storyPublicationSettingsQuery(projectKey: string, enabled = true) {
  return queryOptions({
    queryKey: storyPublicationQueryKeys.settings(projectKey),
    queryFn: () => storyPublicationService.get(projectKey),
    enabled: Boolean(projectKey) && enabled,
  });
}

export function approvedChapterPageQuery(projectKey: string, page: number) {
  return queryOptions({
    queryKey: storyPublicationQueryKeys.approvedPage(projectKey, page),
    queryFn: () => storyPublicationService.listApprovedChapterPage(projectKey, page),
    enabled: Boolean(projectKey),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });
}

export function localPublicStorySnapshotQuery(projectId: string, enabled = true) {
  return queryOptions({
    queryKey: storyPublicationQueryKeys.localSnapshot(projectId),
    queryFn: () => publishingService.localSnapshot(projectId),
    enabled: Boolean(projectId) && enabled,
  });
}
