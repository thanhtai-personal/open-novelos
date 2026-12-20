import { createFileRoute, redirect } from "@tanstack/react-router";
import { normalizeCloudStudioTab } from "@/modules/cloud-workspace/presentation/route-policy";

export const Route = createFileRoute("/cloud-projects/$projectId")({
  validateSearch: (search: Record<string, unknown>) => ({
    tab: normalizeCloudStudioTab(search.tab),
  }),
  beforeLoad: ({ params, search }) => {
    throw redirect({
      to: "/projects/$projectId",
      params: { projectId: params.projectId },
      search: { tab: search.tab, reviewId: undefined },
      replace: true,
    });
  },
});
