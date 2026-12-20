import { createFileRoute } from "@tanstack/react-router";
import { NovelOsPublicPolicyPage } from "@/modules/legal/presentation/pages/NovelOsPublicPolicyPage";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of Use · NovelOS" },
      {
        name: "description",
        content:
          "Terms governing NovelOS Studio and the NovelOS app for ChatGPT.",
      },
    ],
  }),
  component: () => <NovelOsPublicPolicyPage kind="terms" />,
});
