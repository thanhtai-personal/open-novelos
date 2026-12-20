import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { isCloudProjectId } from "@/modules/cloud-workspace/domain/workspace-mode.mjs";
import { projectDashboardQuery } from "@/modules/studio/queries/studio.queries";

export function useSupportProjectScope() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const match = pathname.match(/^\/projects\/([^/]+)(?:\/([^/]+))?/u);
  let routeProjectId = "";
  try {
    routeProjectId = match?.[1] ? decodeURIComponent(match[1]) : "";
  } catch {
    routeProjectId = "";
  }
  const isCloudRoute = Boolean(routeProjectId && isCloudProjectId(routeProjectId));
  const localProjectId = !isCloudRoute && match?.[2] ? routeProjectId : "";
  const dashboardQuery = useQuery({
    ...projectDashboardQuery(localProjectId),
    enabled: Boolean(localProjectId),
  });
  const cloudProjectId = isCloudRoute
    ? routeProjectId
    : dashboardQuery.data?.cloudSync.remoteProjectId ?? null;
  const projectId = localProjectId || (isCloudRoute ? routeProjectId : "");

  return {
    projectId,
    localProjectId: localProjectId || null,
    cloudProjectId,
    inProject: Boolean(projectId),
    aiConfigHref: localProjectId
      ? `/projects/${encodeURIComponent(localProjectId)}/ai-config`
      : cloudProjectId
        ? `/projects/${encodeURIComponent(cloudProjectId)}?tab=aiConfig`
        : null,
  };
}
