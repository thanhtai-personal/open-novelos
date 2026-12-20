import { createFileRoute } from "@tanstack/react-router";
import { PublicChapterPage } from "@/modules/public-stories/presentation/pages/PublicChapterPage";

export const Route = createFileRoute("/stories/$storySlug/chapters/$chapterSlug")({
  component: ChapterRoute,
});

function ChapterRoute() {
  const { storySlug, chapterSlug } = Route.useParams();
  return <PublicChapterPage storySlug={storySlug} chapterSlug={chapterSlug} />;
}
