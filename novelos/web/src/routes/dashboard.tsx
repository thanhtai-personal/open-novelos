import { createFileRoute } from "@tanstack/react-router";
import { HomeDashboardPage } from "@/modules/studio/presentation/pages/HomeDashboardPage";

export const Route = createFileRoute("/dashboard")({ component: HomeDashboardPage });
