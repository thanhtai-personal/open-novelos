import { createFileRoute } from "@tanstack/react-router";
import { AccountSettingsPage } from "@/modules/auth/presentation/pages/AccountSettingsPage";

export const Route = createFileRoute("/settings/account")({ component: AccountSettingsPage });
