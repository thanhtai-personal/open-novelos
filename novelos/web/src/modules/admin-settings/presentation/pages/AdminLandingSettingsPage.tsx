import { Music2, ShieldCheck } from "lucide-react";
import { AdminLandingMusicPanel } from "@/modules/admin-settings/presentation/components/AdminLandingMusicPanel";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function AdminLandingSettingsPage() {
  const account = useWorkspaceAccount();
  const { t } = useUiLanguage();
  const isAdmin = account.user?.role === "admin";
  return (
    <WorkspaceShell
      active="admin-landing"
      title={t("Cài đặt Landing", "Landing settings")}
      description={t("Cấu hình trang giới thiệu NovelOS.", "Configure the NovelOS landing page.")}
    >
      <div className="grid max-w-5xl gap-5">
        <EditorialPageHeader
          eyebrow={t("Quản trị · Hệ thống", "Admin · System")}
          title={t("Cài đặt Landing", "Landing settings")}
          description={t("Cấu hình giao diện và nhạc nền trang giới thiệu, độc lập với hồ sơ tài khoản cá nhân.", "Configure landing presentation and background audio separately from personal account settings.")}
        />
        <div className="flex items-start gap-3 rounded-md border border-primary/20 bg-primary/[.04] p-4 text-sm leading-6 text-muted-foreground">
          <Music2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <p>{t("Cài đặt này áp dụng cho trang giới thiệu NovelOS, không thay đổi âm thanh trong các dự án.", "This setting affects the NovelOS landing page, not individual projects.")}</p>
        </div>
        {isAdmin ? <AdminLandingMusicPanel /> : (
          <InlineNotice show tone="error">
            <ShieldCheck className="mr-2 inline h-4 w-4" aria-hidden="true" />
            {t("Chỉ quản trị viên được chỉnh sửa Landing.", "Only administrators may edit landing settings.")}
          </InlineNotice>
        )}
      </div>
    </WorkspaceShell>
  );
}
