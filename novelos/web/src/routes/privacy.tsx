import { createFileRoute } from "@tanstack/react-router";
import { NovelOsPublicPolicyPage } from "@/modules/legal/presentation/pages/NovelOsPublicPolicyPage";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy · NovelOS" },
      {
        name: "description",
        content: "How NovelOS processes account, project, and OAuth data.",
      },
    ],
  }),
  component: () => <NovelOsPublicPolicyPage kind="privacy" />,
});
