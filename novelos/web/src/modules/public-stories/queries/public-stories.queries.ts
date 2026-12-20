import { queryOptions } from "@tanstack/react-query";
import { publicStoriesService } from "@/modules/public-stories/services/public-stories.service";

export const publicStoryQueryKeys = {
  all: ["public-stories"] as const,
  list: () => [...publicStoryQueryKeys.all, "list"] as const,
  detail: (slug: string) => [...publicStoryQueryKeys.all, "detail", slug] as const,
  chapter: (storySlug: string, chapterSlug: string) =>
    [...publicStoryQueryKeys.all, "chapter", storySlug, chapterSlug] as const,
  progress: (storySlug: string) =>
    [...publicStoryQueryKeys.all, "progress", storySlug] as const,
};

export function publicStoriesQuery() {
  return queryOptions({
    queryKey: publicStoryQueryKeys.list(),
    queryFn: () => publicStoriesService.list(),
    staleTime: 30_000,
  });
}

export function publicStoryQuery(slug: string) {
  return queryOptions({
    queryKey: publicStoryQueryKeys.detail(slug),
    queryFn: () => publicStoriesService.detail(slug),
    staleTime: 30_000,
  });
}

export function publicChapterQuery(storySlug: string, chapterSlug: string) {
  return queryOptions({
    queryKey: publicStoryQueryKeys.chapter(storySlug, chapterSlug),
    queryFn: () => publicStoriesService.chapter(storySlug, chapterSlug),
    staleTime: 30_000,
  });
}

export function readingProgressQuery(storySlug: string) {
  return queryOptions({
    queryKey: publicStoryQueryKeys.progress(storySlug),
    queryFn: () => publicStoriesService.progress(storySlug),
    staleTime: 10_000,
  });
}
