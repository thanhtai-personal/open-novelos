import { useQuery } from "@tanstack/react-query";
import { workspaceProjectHref } from "@/modules/cloud-workspace/domain/workspace-mode.mjs";
import { mergeWorkspaceProjectSources } from "@/modules/cloud-workspace/domain/workspace-project-list.mjs";
import { projectsQuery } from "@/modules/studio/queries/studio.queries";
import { cloudWorkspaceListQuery } from "@/modules/workspace-sync/queries/workspace-sync.queries";
import { workspaceConnectionService } from "@/modules/workspace-sync/services/workspace-connection.service";
import { useBrowserSession } from "@/modules/auth/presentation/hooks/useBrowserSession";

export type ProjectListItem = {
  id: string;
  name: string;
  description: string;
  status: string;
  source: "local" | "cloud";
  locationLabel: string;
  href: string;
};

export function useProjects(enabled = true) {
  const localQuery = useQuery({ ...projectsQuery(), enabled });
  const { session, ready: sessionReady } = useBrowserSession(
    workspaceConnectionService.loadCloudSession,
  );
  const cloudQuery = useQuery({
    ...cloudWorkspaceListQuery(session?.userId ?? null),
    enabled: enabled && Boolean(session),
  });

  const localProjects: ProjectListItem[] = (localQuery.data ?? []).map((project) => ({
    id: project.id,
    name: project.name,
    description: project.description ?? "",
    status: project.status,
    source: "local",
    locationLabel: project.resolvedRoot,
    href: workspaceProjectHref({ kind: "local", projectId: project.id }),
  }));

  const cloudProjects: ProjectListItem[] = (cloudQuery.data ?? []).map((project) => ({
      id: project.id,
      name: project.name,
      description: "",
      status: project.status,
      source: "cloud",
      locationLabel: `NovelOS Cloud · ${project.slug}`,
      href: workspaceProjectHref({ kind: "cloud", projectId: project.id }),
    }));

  const errors = [localQuery.error, cloudQuery.error]
    .filter((error): error is Error => error instanceof Error)
    .map((error) => error.message);

  return {
    projects: mergeWorkspaceProjectSources(localProjects, cloudProjects),
    localProjects,
    cloudProjects,
    error: errors.join("\n"),
    loading:
      enabled &&
      (localQuery.isPending ||
        !sessionReady ||
        (Boolean(session) && cloudQuery.isPending)),
  };
}
