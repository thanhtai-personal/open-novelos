import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { useUiLanguage } from "@/shared/i18n/ui-language";

const WorkspaceSyncPage = lazy(() => import("@/modules/workspace-sync/presentation/pages/WorkspaceSyncPage").then((module) => ({ default: module.WorkspaceSyncPage })));
function creationMode(value: unknown): "local" | "cloud" | undefined { return value === "local" || value === "cloud" ? value : undefined; }
export const Route = createFileRoute("/workspace-sync")({ validateSearch: (search: Record<string, unknown>) => ({ project: typeof search.project === "string" && search.project.trim() ? search.project.trim() : undefined, local: typeof search.local === "string" && search.local.trim() ? search.local.trim() : undefined, create: creationMode(search.create) }), component: WorkspaceSyncRoute });
function WorkspaceSyncRoute() {
  const { project, local, create } = Route.useSearch();
  const { t } = useUiLanguage();
  return <WorkspaceShell active="workspace-sync" title={t("Lưu trữ & đồng bộ", "Storage & sync")} description={t("Quản lý ranh giới Local/Cloud và xử lý đồng bộ khi cần.", "Manage Local/Cloud storage boundaries and sync when needed.")}><WorkspaceSyncPage requestedCloudProjectId={project} requestedLocalWorkspaceId={local} preferredCreationMode={create} embedded /></WorkspaceShell>;
}
