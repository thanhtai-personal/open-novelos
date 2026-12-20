import { createFileRoute, redirect } from "@tanstack/react-router";
import { lazy } from "react";
import {
  isProjectDestination,
  legacyCloudProjectDestination,
} from "@/modules/studio/presentation/route-policy";

const ProjectRoutePage = lazy(() =>
  import("@/modules/studio/presentation/pages/ProjectRoutePage").then(
    (module) => ({ default: module.ProjectRoutePage }),
  ),
);

export const Route = createFileRoute("/projects/$projectId/$destination")({
  validateSearch: (search: Record<string, unknown>) => ({
    view: typeof search.view === "string" ? search.view : undefined,
    section: typeof search.section === "string" ? search.section : undefined,
  }),
  beforeLoad: ({ params, search }) => {
    if (!isProjectDestination(params.destination)) {
      throw redirect({
        to: "/projects/$projectId/$destination",
        params: { projectId: params.projectId, destination: "write" },
        search: { tab: undefined, view: undefined, section: undefined, reviewId: undefined },
      });
    }
    const cloudDestination = legacyCloudProjectDestination(
      params.projectId,
      params.destination,
      search.view,
    );
    if (cloudDestination) {
      throw redirect({
        to: "/projects/$projectId",
        params: { projectId: cloudDestination.projectId },
        search: { tab: cloudDestination.tab, reviewId: undefined },
        replace: true,
      });
    }
  },
  component: ProjectDestinationRoute,
});

function ProjectDestinationRoute() {
  const { projectId, destination } = Route.useParams();
  const { view } = Route.useSearch();
  return (
    <ProjectRoutePage
      projectId={projectId}
      destination={destination}
      view={view}
    />
  );
}
