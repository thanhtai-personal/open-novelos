import { useQuery } from "@tanstack/react-query";
import {
  publicChapterQuery,
  publicStoriesQuery,
  publicStoryQuery,
  readingProgressQuery,
} from "@/modules/public-stories/queries/public-stories.queries";
import { useReadingProgressRecorder } from "@/modules/public-stories/presentation/hooks/useReadingProgressRecorder";

export function usePublicStoriesPageData() {
  return useQuery(publicStoriesQuery());
}

export function usePublicStoryPageData(slug: string) {
  const storyQuery = useQuery(publicStoryQuery(slug));
  const progressQuery = useQuery(readingProgressQuery(slug));
  const storiesQuery = useQuery(publicStoriesQuery());
  const story = storyQuery.data;
  const related = story
    ? (storiesQuery.data ?? [])
        .filter(
          (candidate) =>
            candidate.id !== story.id &&
            (!story.genre || candidate.genre === story.genre),
        )
        .slice(0, 3)
    : [];

  return { progressQuery, related, storyQuery };
}

export function usePublicChapterPageData(
  storySlug: string,
  chapterSlug: string,
) {
  const storyQuery = useQuery(publicStoryQuery(storySlug));
  const chapterQuery = useQuery(publicChapterQuery(storySlug, chapterSlug));
  const story = storyQuery.data;
  const chapter = chapterQuery.data;

  useReadingProgressRecorder(storySlug, chapter);

  const index =
    story && chapter
      ? story.chapters.findIndex((item) => item.id === chapter.id)
      : -1;

  return {
    chapterQuery,
    next:
      story && index >= 0 && index < story.chapters.length - 1
        ? story.chapters[index + 1]
        : undefined,
    previous: story && index > 0 ? story.chapters[index - 1] : undefined,
    storyQuery,
  };
}
