import { createFileRoute } from "@tanstack/react-router";
import { AdminProjectsPage } from "@/modules/workspace-sync/presentation/pages/AdminProjectsPage";

export const Route = createFileRoute("/admin/projects")({ component: AdminProjectsPage });
