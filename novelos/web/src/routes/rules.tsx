import { createFileRoute } from "@tanstack/react-router";
import { NovelOsRulesPage } from "@/modules/legal/presentation/pages/NovelOsRulesPage";

export const Route = createFileRoute("/rules")({
  head: () => ({
    meta: [
      { title: "Luật lệ sáng tác · NovelOS" },
      {
        name: "description",
        content:
          "Quy tắc an toàn nội dung, trách nhiệm tác giả và khẳng định chủ quyền Việt Nam trong NovelOS.",
      },
    ],
  }),
  component: NovelOsRulesPage,
});
