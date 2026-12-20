import { publicStoriesApi } from "@/modules/public-stories/api/public-stories.api";

export const publicStoriesService = {
  list: () => publicStoriesApi.list(),
  detail: (slug: string) => publicStoriesApi.detail(slug),
  chapter: (storySlug: string, chapterSlug: string) =>
    publicStoriesApi.chapter(storySlug, chapterSlug),
  progress: (storySlug: string) => publicStoriesApi.progress(storySlug),
  saveProgress: publicStoriesApi.saveProgress,
} as const;
