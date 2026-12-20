import { createFileRoute } from "@tanstack/react-router";
import { PublicStoriesPage } from "@/modules/public-stories/presentation/pages/PublicStoriesPage";

export const Route = createFileRoute("/stories/")({
  head: () => ({
    meta: [
      { title: "Thư Viện Thế Giới Sống · NovelOS" },
      { name: "description", content: "Danh sách những tác phẩm đã được tác giả NovelOS chủ động công khai." },
    ],
  }),
  component: PublicStoriesPage,
});
