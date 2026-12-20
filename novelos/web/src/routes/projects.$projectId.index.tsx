import { createFileRoute, redirect } from "@tanstack/react-router";
import { isCloudProjectId } from "@/modules/cloud-workspace/presentation/route-policy";

export const Route = createFileRoute("/projects/$projectId/")({
  beforeLoad: ({ params }) => {
    if (isCloudProjectId(params.projectId)) return;
    throw redirect({
      to: "/projects/$projectId/$destination",
      params: { projectId: params.projectId, destination: "write" },
      search: { tab: undefined, view: undefined, section: undefined, reviewId: undefined },
    });
  },
});
