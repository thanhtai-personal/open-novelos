import { queryOptions } from "@tanstack/react-query";
import { studioService } from "@/modules/studio/services/studio.service";

export const studioQueryKeys = {
  all: ["studio"] as const,
  projects: () => [...studioQueryKeys.all, "projects"] as const,
  dashboard: (projectId: string) => [...studioQueryKeys.all, "dashboard", projectId] as const,
};

export function projectsQuery() {
  return queryOptions({
    queryKey: studioQueryKeys.projects(),
    queryFn: () => studioService.listProjects(),
    staleTime: 30_000,
  });
}

export function projectDashboardQuery(projectId: string) {
  return queryOptions({
    queryKey: studioQueryKeys.dashboard(projectId),
    queryFn: () => studioService.getDashboard(projectId),
    staleTime: 5_000,
  });
}
