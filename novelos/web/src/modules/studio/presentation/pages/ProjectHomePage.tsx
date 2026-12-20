import {
  ArrowLeftRight,
  Check,
  Cloud,
  HardDrive,
  Lightbulb,
  X,
} from "lucide-react";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { useProjects } from "@/modules/studio/presentation/hooks/useProjects";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { AppLink } from "@/shared/presentation/AppLink";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { ProjectHomeContent } from "@/modules/studio/presentation/components/ProjectHomeContent";
import { authorProjectActionHref, selectResumeProject } from "@/modules/studio/domain/author-project-navigation";
import { useLastOpenedProject } from "@/modules/studio/presentation/hooks/useLastOpenedProject";
import { useWorkspaceOwnership } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceOwnership";
import { AdminCloudProjectList } from "@/modules/studio/presentation/components/AdminCloudProjectList";
import { useState } from "react";
import { SecondaryInfoButton, SecondaryInfoDrawer } from "@/shared/presentation/SecondaryInfoDrawer";

export function ProjectHomePage() {
  const account = useWorkspaceAccount();
  const isAdmin = account.user.role === "admin";
  const ownership = useWorkspaceOwnership();
  const { projects, localProjects, cloudProjects, error, loading } =
    useProjects(!isAdmin);
  const { t } = useUiLanguage();
  const recentId = useLastOpenedProject(account.user.id);
  const featured = selectResumeProject(projects, recentId);
  const [ideasOpen, setIdeasOpen] = useState(false);

  return (
    <WorkspaceShell
      active="projects"
      title={t("Dự án", "Projects")}
      description={t(
        isAdmin
          ? "Xem thông tin cơ bản của toàn bộ project Cloud. Admin không thể mở nội dung chi tiết từ danh sách này."
          : "Mở Local project hoặc workspace Cloud mà tài khoản hiện tại có quyền truy cập.",
        isAdmin
          ? "View basic information for every Cloud project. Admins cannot open project details from this list."
          : "Open a Local project or a Cloud workspace accessible to the current account.",
      )}
    >
      <EditorialPageHeader
        eyebrow={t("Thư các · Dự án", "Library · Projects")}
        description={t(
          isAdmin
            ? "Danh sách quản trị chỉ hiển thị metadata cần thiết và không cấp quyền truy cập nội dung project."
            : "Local và Cloud là hai workspace độc lập. Chọn tác phẩm theo câu chuyện bạn muốn tiếp tục; storage chỉ là trạng thái đi kèm.",
          isAdmin
            ? "The administrative list exposes only necessary metadata and does not grant access to project content."
            : "Local and Cloud are independent workspaces. Choose the story you want to continue; storage remains contextual metadata.",
        )}
        actions={
          !isAdmin && projects.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <AppLink
                href="/workspace-sync?create=local"
                className="xianxia-primary-action inline-flex h-10 items-center gap-2 px-4 text-sm font-semibold"
              >
                <HardDrive className="h-4 w-4" />
                {t("Tạo Local Workspace", "Create Local Workspace")}
              </AppLink>
              <AppLink
                href="/workspace-sync?create=cloud"
                className="xianxia-toolbar-control inline-flex h-10 items-center gap-2 px-4 text-sm"
              >
                <Cloud className="h-4 w-4" />
                {t("Tạo trên Cloud", "Create on Cloud")}
              </AppLink>
              <SecondaryInfoButton label={t("Ý tưởng", "Ideas")} onClick={() => setIdeasOpen(true)} />
            </div>
          ) : undefined
        }
      />

      <InlineNotice
        show={!isAdmin && Boolean(error)}
        tone="error"
        visibleClassName="mt-5"
        className="p-4 text-sm"
      >
        {error}
      </InlineNotice>

      <InlineNotice
        show={Boolean(ownership.error)}
        tone="error"
        visibleClassName="mt-5"
        className="p-4 text-sm"
      >
        {ownership.error instanceof Error ? ownership.error.message : ""}
      </InlineNotice>

      {!isAdmin && ownership.ownerTransferRequests.length > 0 ? (
        <section className="mt-6 rounded-xl border border-primary/30 bg-card/70 p-5">
          <div className="flex items-center gap-2 text-primary">
            <ArrowLeftRight className="h-4 w-4" />
            <h2 className="text-sm font-semibold text-foreground">
              {t("Đề nghị chuyển quyền sở hữu", "Ownership transfer requests")}
            </h2>
            <span className="ml-auto font-mono text-[11px] text-muted-foreground">
              {ownership.ownerTransferRequests.length}
            </span>
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            {t(
              "Quyền sở hữu chỉ thay đổi nếu bạn chấp thuận. Nếu từ chối, project tiếp tục thuộc về bạn.",
              "Ownership changes only if you approve. If you reject, the project remains yours.",
            )}
          </p>
          <div className="mt-4 grid gap-3">
            {ownership.ownerTransferRequests.map((request) => (
              <article
                key={request.id}
                className="flex flex-col gap-3 rounded-lg border border-border bg-background/70 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-foreground">
                    {request.projectName}
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {t("Đề nghị chuyển cho", "Proposed new author")}:{" "}
                    {request.requestedOwnerDisplayName ||
                      request.requestedOwnerEmail ||
                      request.requestedOwnerUserId}
                  </div>
                  <div className="mt-1 font-mono text-[11px] text-muted-foreground">
                    {request.projectSlug}
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    disabled={ownership.ownerTransferBusy}
                    onClick={() =>
                      void ownership
                        .decideOwnerTransfer({
                          requestId: request.id,
                          decision: "REJECT",
                        })
                        .catch(() => undefined)
                    }
                    className="xianxia-toolbar-control inline-flex min-h-9 items-center gap-2 px-3 text-xs disabled:opacity-40"
                  >
                    <X className="h-3.5 w-3.5" />
                    {t("Từ chối", "Reject")}
                  </button>
                  <button
                    type="button"
                    disabled={ownership.ownerTransferBusy}
                    onClick={() =>
                      void ownership
                        .decideOwnerTransfer({
                          requestId: request.id,
                          decision: "APPROVE",
                        })
                        .catch(() => undefined)
                    }
                    className="xianxia-primary-action inline-flex min-h-9 items-center gap-2 px-3 text-xs font-semibold disabled:opacity-40"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {t("Đồng ý chuyển", "Approve transfer")}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {isAdmin ? (
        <AdminCloudProjectList
          loading={ownership.adminProjectsLoading}
          projects={ownership.adminProjects}
        />
      ) : (
        <ProjectHomeContent
          loading={loading}
          projects={projects}
          localCount={localProjects.length}
          cloudCount={cloudProjects.length}
          featured={featured}
        />
      )}
      <SecondaryInfoDrawer
        open={ideasOpen}
        onClose={() => setIdeasOpen(false)}
        title={t("Ý tưởng", "Ideas")}
        description={t("Ghi ý tưởng trước khi mở dự án, hoặc quản lý ý tưởng của tác phẩm đang tiếp tục.", "Capture an idea before opening a project, or manage ideas for the current work.")}
      >
        <div className="flex flex-wrap gap-2">
          <AppLink href="/ideas?create=1" className="xianxia-toolbar-control inline-flex h-10 items-center gap-2 px-4 text-sm">
            <Lightbulb className="h-4 w-4" />
            {t("Tạo ý tưởng", "Create idea")}
          </AppLink>
          {featured ? (
            <AppLink href={authorProjectActionHref(featured, "plan", "ideas")} className="xianxia-toolbar-control inline-flex h-10 items-center gap-2 px-4 text-sm">
              <Lightbulb className="h-4 w-4" />
              {t("Quản lý ý tưởng", "Manage ideas")}
            </AppLink>
          ) : null}
        </div>
      </SecondaryInfoDrawer>
    </WorkspaceShell>
  );
}
