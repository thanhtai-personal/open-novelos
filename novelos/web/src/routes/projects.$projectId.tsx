import { Outlet, createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import {
  isCloudProjectId,
  normalizeCloudStudioTab,
} from "@/modules/cloud-workspace/presentation/route-policy";
import type { ResourceExplorerSearch } from "@/modules/cloud-workspace/domain/resource-explorer-config";

const CloudWorkspacePage = lazy(() =>
  import("@/modules/cloud-workspace/presentation/pages/CloudWorkspacePage").then(
    (module) => ({ default: module.CloudWorkspacePage }),
  ),
);

export const Route = createFileRoute("/projects/$projectId")({
  validateSearch: (search: Record<string, unknown>) => ({
    tab: normalizeCloudStudioTab(search.tab),
    reviewId: typeof search.reviewId === "string" ? search.reviewId : undefined,
    ...parseExplorerSearch(search),
  }),
  component: ProjectWorkspaceRoute,
});

function ProjectWorkspaceRoute() {
  const { projectId } = Route.useParams();
  const { tab, reviewId, rq, rs, rtag, rt, rc, rf, rscope, rg, rsort, rp, rsel } = Route.useSearch();
  const navigate = Route.useNavigate();

  if (isCloudProjectId(projectId)) {
    return (
      <CloudWorkspacePage
        projectId={projectId}
        tab={tab ?? "overview"}
        reviewId={reviewId}
        explorerSearch={{ rq, rs, rtag, rt, rc, rf, rscope, rg, rsort, rp, rsel }}
        onExplorerSearchChange={(patch: Partial<ResourceExplorerSearch>, replace = false) =>
          void navigate({ search: (previous) => ({ ...previous, ...patch }), replace, resetScroll: false })}
        onTabChange={(next, selectedResourceId) => void navigate({
          search: { tab: next, reviewId: undefined, rsel: selectedResourceId }, replace: true,
        })}
        onOpenReview={(id) => void navigate({ search: { tab: "reviews", reviewId: id }, replace: true })}
      />
    );
  }

  return <Outlet />;
}

function boundedSearch(value: unknown, maxLength = 160): string | undefined {
  return typeof value === "string" && value.length <= maxLength && value.trim() ? value : undefined;
}

function parseExplorerSearch(search: Record<string, unknown>): ResourceExplorerSearch {
  const result: ResourceExplorerSearch = {};
  for (const key of ["rq", "rs", "rtag", "rt", "rc", "rf", "rscope", "rg", "rsort", "rp", "rsel"] as const) {
    const value = boundedSearch(search[key], key === "rs" ? 80 : key === "rtag" || key === "rc" ? 120 : 160);
    if (value && (key !== "rsel" || /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value))) result[key] = value;
  }
  return result;
}
