import { createFileRoute } from "@tanstack/react-router";
import { AdminUsersPage } from "@/modules/admin-users/presentation/pages/AdminUsersPage";

export const Route = createFileRoute("/admin/users")({ component: AdminUsersPage });
