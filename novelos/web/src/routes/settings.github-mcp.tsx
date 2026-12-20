import { createFileRoute } from "@tanstack/react-router";
import { GithubMcpSettingsPage } from "@/modules/github-sync/presentation/pages/GithubMcpSettingsPage";

export const Route = createFileRoute("/settings/github-mcp")({
  validateSearch: (search: Record<string, unknown>) => ({
    projectId:
      typeof search.projectId === "string" ? search.projectId : undefined,
  }),
  component: GithubMcpSettingsRoute,
});

function GithubMcpSettingsRoute() {
  const { projectId } = Route.useSearch();
  return <GithubMcpSettingsPage requestedProjectId={projectId} />;
}
