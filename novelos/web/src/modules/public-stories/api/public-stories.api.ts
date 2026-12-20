import { authenticatedApiRequest, initializeAuth, publicApiRequest } from "@/modules/auth/infrastructure/auth.gateway";
import type { PublicChapter, PublicStory, PublicStorySummary, ReadingProgress } from "@/modules/public-stories/domain/public-story.types";

export const publicStoriesApi = {
  list() { return publicApiRequest<PublicStorySummary[]>("/stories"); },
  detail(slug: string) { return publicApiRequest<PublicStory>(`/stories/${encodeURIComponent(slug)}`); },
  chapter(storySlug: string, chapterSlug: string) { return publicApiRequest<PublicChapter>(`/stories/${encodeURIComponent(storySlug)}/chapters/${encodeURIComponent(chapterSlug)}`); },
  async progress(storySlug: string) {
    if (!(await initializeAuth())) return null;
    const rows = await authenticatedApiRequest<ReadingProgress[]>("/reading-progress");
    return rows.find((row) => row.storySlug === storySlug) ?? null;
  },
  async saveProgress(input: { storySlug: string; chapter: PublicChapter; scrollPosition: number; completed: boolean; readSeconds: number }) {
    if (!(await initializeAuth())) return null;
    return authenticatedApiRequest<ReadingProgress>("/reading-progress", {
      method: "PUT",
      body: JSON.stringify({ storySlug: input.storySlug, chapterSlug: input.chapter.slug, chapterNumber: input.chapter.number, chapterTitle: input.chapter.title, chapterId: input.chapter.id, scrollPosition: input.scrollPosition, completed: input.completed, readSeconds: input.readSeconds, readAt: new Date().toISOString() }),
    });
  },
} as const;
