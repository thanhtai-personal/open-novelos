import { createFileRoute } from "@tanstack/react-router";
import { AdminLandingSettingsPage } from "@/modules/admin-settings/presentation/pages/AdminLandingSettingsPage";

export const Route = createFileRoute("/admin/settings/landing")({
  component: AdminLandingSettingsPage,
});
