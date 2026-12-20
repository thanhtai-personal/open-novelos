import { createFileRoute } from "@tanstack/react-router";
import { NotionSyncSettingsPage } from "@/modules/notion-sync/presentation/pages/NotionSyncSettingsPage";

export const Route = createFileRoute("/settings/notion-sync")({
  validateSearch: (search: Record<string, unknown>) => ({
    projectId:
      typeof search.projectId === "string" ? search.projectId : undefined,
  }),
  component: NotionSyncSettingsRoute,
});

function NotionSyncSettingsRoute() {
  const { projectId } = Route.useSearch();
  return <NotionSyncSettingsPage requestedProjectId={projectId} />;
}
