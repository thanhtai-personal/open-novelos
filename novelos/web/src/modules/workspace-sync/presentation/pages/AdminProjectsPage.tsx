import { ShieldCheck, UsersRound } from "lucide-react";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { useWorkspaceSyncController } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSyncController";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { AdminProjectRegistryPanel } from "@/modules/workspace-sync/presentation/components/AdminProjectRegistryPanel";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function AdminProjectsPage() {
  const sync = useWorkspaceSyncController();
  const { t } = useUiLanguage();
  return (
    <WorkspaceShell
      active="admin"
      title={t("Dự án & sở hữu", "Projects & ownership")}
      description={t(
        "Quản lý danh mục dự án Cloud và quyền sở hữu ngoài phạm vi từng dự án.",
        "Manage Cloud project ownership outside individual writing workspaces.",
      )}
    >
      <header className="editorial-page-header">
        <div className="min-w-0">
        <div className="editorial-kicker">{t("Quản trị · Dự án & sở hữu", "Admin · Projects & ownership")}</div>
        <div className="mt-3 flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
          <div>
            <h1 className="editorial-page-title">
              {t("Dự án & quyền sở hữu", "Projects & ownership")}
            </h1>
            <p className="editorial-page-copy">
              {t(
                "Theo dõi project Cloud, xử lý project chưa có tác giả và các yêu cầu chuyển quyền. Nội dung truyện vẫn nằm ngoài phạm vi truy cập trực tiếp của admin.",
                "Track Cloud projects, resolve ownerless projects, and handle ownership transfers. Story content remains outside direct admin access.",
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-2"><ShieldCheck className="h-4 w-4 text-primary" /><b className="text-base text-primary">{sync.ownerlessProjects.length}</b> {t("chưa có chủ", "ownerless")}</span>
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-ink/30 bg-indigo-ink/10 px-3 py-2"><UsersRound className="h-4 w-4 text-indigo-ink" /><b className="text-base text-indigo-ink">{sync.assignableAuthors.length}</b> {t("tác giả có thể gán", "assignable authors")}</span>
          </div>
        </div>
        </div>
      </header>
      <InlineNotice show={Boolean(sync.error)} tone="error" visibleClassName="mt-5">{sync.error}</InlineNotice>
      {!sync.session ? (
        <InlineNotice show tone="warning" visibleClassName="mt-5">
          {t("Hãy đăng nhập Cloud trước khi mở khu vực quản trị.", "Sign in to Cloud before opening administration.")}
        </InlineNotice>
      ) : !sync.canAssignOwners ? (
        <InlineNotice show tone="warning" visibleClassName="mt-5">
          {t("Chỉ role admin được thực hiện việc gán chủ sở hữu.", "Only the admin role can assign owners.")}
        </InlineNotice>
      ) : (
        <>
          <section className="mt-6 flex items-start gap-3 rounded-xl border border-l-4 border-primary/25 border-l-primary bg-primary/6 p-4">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div>
              <div className="text-sm font-medium text-foreground">{t("Giới hạn quyền sở hữu", "Ownership boundary")}</div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {t("Chỉ project chưa có chủ mới có thể gán trực tiếp. Project đã có tác giả vẫn cần tác giả hiện tại chấp thuận việc chuyển quyền.", "Only ownerless projects can be assigned directly. Projects with an author still require the current author's approval for ownership transfer.")}
              </p>
            </div>
          </section>
          <AdminProjectRegistryPanel sync={sync} />
        </>
      )}
    </WorkspaceShell>
  );
}
