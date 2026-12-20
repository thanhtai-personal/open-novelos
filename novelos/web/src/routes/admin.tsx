import { Outlet, createFileRoute, useRouterState } from "@tanstack/react-router";
import { AdminOverviewPage } from "@/modules/admin-overview/presentation/pages/AdminOverviewPage";

export const Route = createFileRoute("/admin")({
  component: AdminRouteView,
});

function AdminRouteView() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // TanStack's regenerated file-route tree nests /admin/* under /admin.
  // Preserve the overview at the root while rendering deeper pages through Outlet.
  if (pathname === "/admin" || pathname === "/admin/") return <AdminOverviewPage />;
  return <Outlet />;
}
