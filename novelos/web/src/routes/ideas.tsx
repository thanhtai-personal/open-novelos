import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";

const WorkspaceIdeasPage = lazy(() =>
  import("@/modules/studio/presentation/pages/WorkspaceIdeasPage").then(
    (module) => ({ default: module.WorkspaceIdeasPage }),
  ),
);

export const Route = createFileRoute("/ideas")({
  validateSearch: (search: Record<string, unknown>) => ({
    create: search.create === "1",
  }),
  component: IdeasRoute,
});

function IdeasRoute() {
  const { create } = Route.useSearch();
  return <WorkspaceIdeasPage autoCreate={create} />;
}
