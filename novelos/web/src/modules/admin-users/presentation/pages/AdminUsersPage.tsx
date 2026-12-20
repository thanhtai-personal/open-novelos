import { ShieldCheck } from "lucide-react";
import { AdminUserAccessPanel } from "@/modules/admin-users/presentation/components/AdminUserAccessPanel";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { InlineNotice } from "@/shared/presentation/InlineNotice";

export function AdminUsersPage() {
  const account = useWorkspaceAccount();
  const { t } = useUiLanguage();
  const isAdmin = account.user.role === "admin";

  return (
    <WorkspaceShell
      active="admin-users"
      title={t("Người dùng & quyền", "People & access")}
      description={t(
        "Xét duyệt yêu cầu vào NovelOS Studio và quản lý vai trò người dùng.",
        "Review NovelOS Studio access requests and manage user roles.",
      )}
    >
      <div className="grid gap-6">
        <EditorialPageHeader
          eyebrow={t("Quản trị · Tài khoản", "Admin · Accounts")}
          title={t("Người dùng & quyền truy cập", "People & access")}
          description={t(
            "Ưu tiên duyệt các yêu cầu cấp quyền Editor, sau đó kiểm tra và quản lý vai trò từng tài khoản.",
            "Prioritize Editor access requests, then review and manage account roles.",
          )}
        />

        <section className="flex items-start gap-3 border border-jade/20 bg-jade/[.04] p-4">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-jade" />
          <p className="text-sm leading-6 text-muted-foreground">
            {t(
              "Chỉ admin mới truy cập được màn hình này. Duyệt yêu cầu sẽ cấp role Editor để người dùng vào NovelOS Studio.",
              "Only admins can access this screen. Approving a request grants the Editor role so the user can enter NovelOS Studio.",
            )}
          </p>
        </section>

        {isAdmin ? (
          <AdminUserAccessPanel currentUserId={account.user.id} />
        ) : (
          <InlineNotice show tone="error">
            {t("Bạn cần quyền admin để xem và duyệt yêu cầu.", "Admin access is required to view and review requests.")}
          </InlineNotice>
        )}
      </div>
    </WorkspaceShell>
  );
}
