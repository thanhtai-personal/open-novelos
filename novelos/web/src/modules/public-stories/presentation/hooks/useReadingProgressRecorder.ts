import { useEffect, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { PublicChapter } from "@/modules/public-stories/domain/public-story.types";
import { publicStoryQueryKeys } from "@/modules/public-stories/queries/public-stories.queries";
import { publicStoriesService } from "@/modules/public-stories/services/public-stories.service";

export function useReadingProgressRecorder(storySlug: string, chapter: PublicChapter | undefined) {
  const startedAt = useRef(Date.now());
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (input: { scrollPosition: number; completed: boolean }) =>
      chapter
        ? publicStoriesService.saveProgress({
            storySlug,
            chapter,
            scrollPosition: input.scrollPosition,
            completed: input.completed,
            readSeconds: Math.max(0, Math.round((Date.now() - startedAt.current) / 1000)),
          })
        : Promise.resolve(null),
    onSuccess: (progress) => {
      if (progress) queryClient.setQueryData(publicStoryQueryKeys.progress(storySlug), progress);
    },
  });

  useEffect(() => {
    if (!chapter || typeof window === "undefined") return;
    startedAt.current = Date.now();
    let timer = 0;
    const save = () => {
      const scrollable = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const ratio = Math.max(0, Math.min(1, window.scrollY / scrollable));
      mutation.mutate({ scrollPosition: ratio, completed: ratio >= 0.92 });
    };
    const onScroll = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(save, 1200);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      save();
    };
  }, [chapter?.id, storySlug]);
}
