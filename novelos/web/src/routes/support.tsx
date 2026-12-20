import { createFileRoute } from "@tanstack/react-router";
import { NovelOsPublicPolicyPage } from "@/modules/legal/presentation/pages/NovelOsPublicPolicyPage";

export const Route = createFileRoute("/support")({
  head: () => ({
    meta: [
      { title: "NovelOS Support" },
      {
        name: "description",
        content:
          "Connect, revoke access, and troubleshoot NovelOS for ChatGPT.",
      },
    ],
  }),
  component: () => <NovelOsPublicPolicyPage kind="support" />,
});
