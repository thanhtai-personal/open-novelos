import { createFileRoute } from "@tanstack/react-router";
import { PublicStoryPage } from "@/modules/public-stories/presentation/pages/PublicStoryPage";

export const Route = createFileRoute("/stories/$slug")({
  component: StoryRoute,
});

function StoryRoute() {
  const { slug } = Route.useParams();
  return <PublicStoryPage slug={slug} />;
}
