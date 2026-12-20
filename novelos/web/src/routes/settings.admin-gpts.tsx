import { createFileRoute } from "@tanstack/react-router";
import { AdminGptSettingsPage } from "@/modules/auth/presentation/pages/AdminGptSettingsPage";

export const Route = createFileRoute("/settings/admin-gpts")({ component: AdminGptSettingsPage });
