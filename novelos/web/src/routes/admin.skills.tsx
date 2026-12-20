import { Outlet, createFileRoute, useRouterState } from "@tanstack/react-router";
import { SkillLibraryPage } from "@/modules/admin-skills/presentation/pages/SkillLibraryPage";

export const Route = createFileRoute("/admin/skills")({
  validateSearch: (search: Record<string, unknown>) => ({
    skillId:
      typeof search.skillId === "string" && search.skillId.trim()
        ? search.skillId.trim()
        : undefined,
  }),
  component: AdminSkillsRoute,
});

function AdminSkillsRoute() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { skillId } = Route.useSearch();
  if (pathname.startsWith("/admin/skills/")) return <Outlet />;
  return <SkillLibraryPage initialSkillId={skillId} />;
}
