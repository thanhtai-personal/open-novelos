import { Blocks, Cloud, FolderOpen, Github, Link2, LogOut, Plus } from "lucide-react";
import { useState } from "react";
import type { useWorkspaceSyncController } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSyncController";
import { AnimatedReveal } from "@/shared/presentation/AnimatedReveal";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { formatUiDate } from "@/shared/i18n/formatters";
import { buildCloudWorkspaceCreateInput, validateCloudWorkspaceSlug } from "@/modules/workspace-sync/domain/cloud-workspace-create.mjs";
import {
  localRestoreMessage,
  syncStatusLabel,
} from "@/modules/workspace-sync/presentation/utils/workspace-connection-labels";
import { SecondaryInfoButton, SecondaryInfoDrawer } from "@/shared/presentation/SecondaryInfoDrawer";

type Controller = ReturnType<typeof useWorkspaceSyncController>;

export function WorkspaceConnectionPanel({
  sync,
  preferredCreationMode,
}: {
  sync: Controller;
  preferredCreationMode?: "local" | "cloud";
}) {
  const { language, t } = useUiLanguage();
  const [integrationsOpen, setIntegrationsOpen] = useState(false);
  const remembered = sync.local
    ? (sync.recents.find(
        (item) => item.workspaceId === sync.local?.manifest.workspaceId,
      ) ?? sync.rememberedLocal)
    : sync.rememberedLocal;
  const cloudCreateInput = buildCloudWorkspaceCreateInput({
    name: sync.form.cloudName,
    slug: sync.form.cloudSlug,
    localWorkspaceId: sync.local?.manifest.workspaceId,
    localWorkspaceName: sync.local?.manifest.name,
  });
  const cloudSlugValidation = validateCloudWorkspaceSlug(
    sync.form.cloudSlug,
    sync.cloudProjects.map((project) => project.slug),
  );
  const selectedCloudProjectQuery = sync.cloudProject
    ? `?projectId=${encodeURIComponent(sync.cloudProject.id)}`
    : "";
  return (
    <section className="grid gap-4 xl:grid-cols-2">
      <div
        id="create-local-workspace"
        className={`xianxia-panel scroll-mt-4 p-4 ${preferredCreationMode === "local" ? "ring-1 ring-jade/60" : ""}`}
      >
        <div className="flex items-center gap-2">
          <FolderOpen className="h-5 w-5 text-jade" />
          <h2 className="font-semibold">
            {t("Markdown cục bộ", "Local Markdown")}
          </h2>
        </div>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          {t(
            "Dự án được đọc và ghi trực tiếp trong thư mục bạn cấp quyền. Không cần máy chủ NovelOS.",
            "The project is read/written directly in the folder you authorize. NovelOS Server is not required.",
          )}
        </p>

        <InlineNotice
          show={!sync.local && Boolean(sync.localRestoreIssue)}
          tone="warning"
          visibleClassName="mt-4"
        >
          {sync.localRestoreIssue
            ? localRestoreMessage(sync.localRestoreIssue, t)
            : null}
        </InlineNotice>

        {!sync.localSupported ? (
          <p className="mt-4 rounded-md border border-amber-300/30 bg-amber-300/5 p-3 text-sm text-amber-200">
            {t(
              "Trình duyệt hiện tại không hỗ trợ không gian làm việc cục bộ hoặc trang chưa chạy trong ngữ cảnh bảo mật.",
              "This browser does not support Local Workspace or the page is not running in a secure context.",
            )}
          </p>
        ) : (
          <button
            type="button"
            onClick={() => void sync.actions.chooseLocalWorkspace()}
            disabled={Boolean(sync.busy)}
            className="mt-4 inline-flex items-center gap-2 rounded-md border border-jade/30 bg-jade/10 px-3 py-2 text-sm font-medium text-jade disabled:opacity-40"
          >
            <FolderOpen className="h-4 w-4" />
            {sync.localRestoreIssue
              ? t(
                  `Chọn lại thư mục “${sync.localRestoreIssue.name}”`,
                  `Choose the “${sync.localRestoreIssue.name}” folder again`,
                )
              : t("Mở / tạo không gian làm việc cục bộ", "Open / create Local Workspace")}
          </button>
        )}

        {sync.local && (
          <div className="mt-4 rounded-md border border-border bg-background/25 p-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate font-medium text-foreground">
                  {sync.local.manifest.name}
                </div>
                <div className="mt-0.5 truncate text-xs text-muted-foreground">
                  {t("Thư mục", "Folder")}: {sync.local.handle.name}
                </div>
              </div>
              <span
                className={`shrink-0 rounded-full border px-2 py-1 text-[11px] font-medium ${sync.linkedCloudProjectId ? "border-jade/30 bg-jade/10 text-jade" : "border-border text-muted-foreground"}`}
              >
                {sync.linkedCloudProjectId
                  ? t("Đã kết nối", "Connected")
                  : t("Chưa kết nối", "Not connected")}
              </span>
            </div>
            <details className="mt-2">
              <summary className="cursor-pointer text-xs text-muted-foreground">
                {t("Chi tiết kỹ thuật", "Technical detail")}
              </summary>
              <div className="mt-1 break-all text-xs text-muted-foreground">
                {t("Mã không gian làm việc", "Workspace ID")}: {sync.local.manifest.workspaceId}
              </div>
            </details>
            {remembered?.lastSyncAt && (
              <div className="mt-2 border-t border-border pt-2 text-xs text-muted-foreground">
                {syncStatusLabel(remembered.lastSyncState, t)} ·{" "}
                {formatUiDate(remembered.lastSyncAt, language)}
              </div>
            )}
          </div>
        )}

        {!sync.local && remembered && (
          <div className="mt-4 rounded-md border border-jade/25 bg-jade/5 p-3 text-sm">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate font-medium text-foreground">
                  {remembered.name}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {remembered.remoteProjectId
                    ? t(
                        "Thư mục và liên kết đám mây đã được lưu trên trình duyệt này.",
                        "The folder and Cloud link are saved in this browser.",
                      )
                    : t(
                        "Thư mục đã được lưu trên trình duyệt này.",
                        "The folder is saved in this browser.",
                      )}
                </div>
              </div>
              <span className="shrink-0 rounded-full border border-amber-300/30 bg-amber-300/5 px-2 py-1 text-[11px] font-medium text-amber-200">
                {remembered.remoteProjectId
                  ? t("Đã nhớ kết nối", "Connection saved")
                  : t("Chờ quyền truy cập thư mục", "Folder permission")}
              </span>
            </div>
            {remembered.lastSyncAt && (
              <div className="mt-2 border-t border-border pt-2 text-xs text-muted-foreground">
                {syncStatusLabel(remembered.lastSyncState, t)} ·{" "}
                {formatUiDate(remembered.lastSyncAt, language)}
              </div>
            )}
          </div>
        )}

        {sync.recents.length > 0 && (
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-medium text-foreground">
              {t(`Không gian làm việc gần đây (${sync.recents.length})`, `Recent workspaces (${sync.recents.length})`)}
            </summary>

          <div className="mt-4">
            <div className="mb-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
              {t("Không gian làm việc gần đây", "Recent workspaces")}
            </div>
            <div className="border-t border-border">
              {sync.recents.slice(0, 5).map((item) => (
                <button
                  key={item.workspaceId}
                  type="button"
                  onClick={() => void sync.actions.openRecent(item.workspaceId)}
                  disabled={Boolean(sync.busy)}
                  className="flex w-full items-center justify-between border-b border-border px-1 py-2.5 text-left text-sm hover:bg-card/70 disabled:opacity-40"
                >
                  <span>{item.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {formatUiDate(item.savedAt, language)}
                  </span>
                </button>
              ))}
            </div>
          </div>
                  </details>
        )}
      </div>

      <div
        id="create-cloud-project"
        className={`xianxia-panel scroll-mt-4 p-4 ${preferredCreationMode === "cloud" ? "ring-1 ring-indigo-300/60" : ""}`}
      >
        <div className="flex items-center gap-2">
          <Cloud className="h-5 w-5 text-indigo-300" />
          <h2 className="font-semibold">
            {t("NovelOS Cloud", "NovelOS Cloud")}
          </h2>
        </div>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          {t(
            "Đám mây là một dịch vụ nền độc lập. Hệ thống chỉ kết nối và đồng bộ khi bạn chủ động chọn.",
            "Cloud is an independent backend. It only connects and syncs when you explicitly choose.",
          )}
        </p>

        {!sync.session ? (
          <div className="mt-4 rounded-md border border-jade/20 bg-jade/5 p-3 text-sm leading-6 text-muted-foreground">
            <p>
              {t(
                "NovelOS Cloud chỉ dùng phiên đăng nhập Google của NovelOS. Hãy về trang chủ để đăng nhập bằng Google.",
                "NovelOS Cloud uses your NovelOS Google session. Return home to sign in with Google.",
              )}
            </p>
            <AppLink
              href="/"
              className="mt-3 inline-flex items-center rounded-md border border-jade/30 bg-jade px-3 py-2 font-medium text-jade-foreground transition-colors hover:bg-jade/90"
            >
              {t("Đăng nhập bằng Google", "Sign in with Google")}
            </AppLink>
          </div>
        ) : (
          <>
            <div className="mt-4 flex items-center justify-between gap-3 rounded-md border border-border bg-background/25 p-3 text-sm">
              <div className="min-w-0">
                <div className="truncate font-medium">
                  {sync.session.email ?? sync.session.userId}
                </div>
                <div className="text-xs text-muted-foreground">
                  {t("Đã đăng nhập", "Signed in")}
                </div>
              </div>
              <button
                type="button"
                onClick={sync.actions.signOut}
                className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <LogOut className="h-3.5 w-3.5" /> {t("Đăng xuất", "Sign out")}
              </button>
            </div>

            {sync.cloudProject && sync.cloudProjects.length > 1 ? (
              <details className="mt-4">
                <summary className="cursor-pointer text-sm font-medium text-foreground">
                  {t(`Chọn dự án đám mây khác (${sync.cloudProjects.length})`, `Choose another Cloud project (${sync.cloudProjects.length})`)}
                </summary>
            <div className="mt-4 border-t border-border">
              {sync.cloudProjects.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => sync.actions.selectCloud(project)}
                  disabled={Boolean(sync.busy)}
                  className={`flex w-full items-center justify-between border-b px-1 py-2.5 text-left text-sm disabled:opacity-40 ${
                    sync.cloudProject?.id === project.id
                      ? "border-jade bg-jade/5 text-jade"
                      : "border-border hover:bg-card/70"
                  }`}
                >
                  <span className="truncate">{project.name}</span>
                  <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
              ))}
            </div>
              </details>
            ) : (
            <div className="mt-4 border-t border-border">
              {sync.cloudProjects.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => sync.actions.selectCloud(project)}
                  disabled={Boolean(sync.busy)}
                  className={`flex w-full items-center justify-between border-b px-1 py-2.5 text-left text-sm disabled:opacity-40 ${
                    sync.cloudProject?.id === project.id
                      ? "border-jade bg-jade/5 text-jade"
                      : "border-border hover:bg-card/70"
                  }`}
                >
                  <span className="truncate">{project.name}</span>
                  <Link2 className="h-4 w-4 shrink-0 text-muted-foreground" />
                </button>
              ))}
            </div>
            )}

            <AnimatedReveal show={Boolean(sync.cloudProject)}>
              <div className="mt-4 rounded-md border border-indigo-300/20 bg-indigo-300/5 p-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-foreground">
                      {sync.cloudProject?.name}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {t("Phiên bản tri thức", "Knowledge version")} v
                      {sync.cloudProject?.knowledgeVersion}
                      {" · "}{t("Bản sửa đổi", "Revision")} {sync.cloudProject?.revision}
                    </div>
                  </div>
                  {sync.cloudProject && (
                    <AppLink
                      href={`/projects/${encodeURIComponent(sync.cloudProject.id)}`}
                      className="shrink-0 text-xs text-indigo-200 underline-offset-4 hover:underline"
                    >
                      {t("Mở bản đám mây", "Open Cloud")}
                    </AppLink>
                  )}
                </div>
                {!sync.local && (
                  <p className="mt-3 border-t border-border pt-3 text-xs leading-5 text-muted-foreground">
                    {t(
                      "Bản chỉ lưu trên đám mây đã sẵn sàng; không gian làm việc cục bộ chỉ cần khi bạn muốn kết nối và đồng bộ.",
                      "Cloud-only is ready; a Local Workspace is only needed when you want to connect and sync.",
                    )}
                  </p>
                )}
                {sync.local && sync.cloudProject && (
                  <button
                    type="button"
                    onClick={() => {
                      const project = sync.cloudProject;
                      if (!project) return;
                      const linkedElsewhere =
                        Boolean(sync.linkedCloudProjectId) &&
                        sync.linkedCloudProjectId !== project.id;
                      if (
                        linkedElsewhere &&
                        !window.confirm(
                          t(
                            `Bản cục bộ đang liên kết với một Cloud project khác. Chuyển đích đồng bộ sang "${project.name}"? Các mốc đồng bộ cũ sẽ được bỏ, bạn sẽ xem preview và tự quyết định mọi khác biệt trước khi đồng bộ.`,
                            `This Local Workspace is linked to a different Cloud project. Switch its sync target to "${project.name}"? Old sync baselines are dropped, so you review every difference in the preview before syncing.`,
                          ),
                        )
                      ) {
                        return;
                      }
                      void sync.actions.bindCloud({ rebind: linkedElsewhere });
                    }}
                    disabled={
                      Boolean(sync.busy) ||
                      sync.linkedCloudProjectId === sync.cloudProject.id
                    }
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-md border border-jade/30 bg-jade/10 px-3 py-2 text-xs font-medium text-jade transition-colors hover:bg-jade/15 disabled:opacity-50"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    {sync.linkedCloudProjectId === sync.cloudProject.id
                      ? t("Đã kết nối hai phía", "Endpoints connected")
                      : t("Kết nối bản cục bộ với đám mây", "Connect Local to Cloud")}
                  </button>
                )}
              </div>
            </AnimatedReveal>

            <details className="mt-4" open={preferredCreationMode === "cloud" || sync.cloudProjects.length === 0}>
              <summary className="cursor-pointer text-sm font-medium text-foreground">
                {t("Tạo dự án mới trên đám mây", "Create a new Cloud project")}
              </summary>
            <div className="mt-4 grid gap-2 border-t border-border pt-4">
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {t("Tạo dự án mới trên đám mây", "Create new Cloud project")}
              </div>
              <input
                value={sync.form.cloudName}
                onChange={(event) => sync.form.setCloudName(event.target.value)}
                placeholder={t("Tên dự án", "Project name")}
                className="rounded-md border border-input bg-background/50 px-3 py-2 text-sm"
              />
              <input
                value={sync.form.cloudSlug}
                onChange={(event) => sync.form.setCloudSlug(event.target.value)}
                onBlur={() => sync.form.setCloudSlug(cloudCreateInput.slug)}
                aria-invalid={Boolean(sync.form.cloudSlug) && !cloudSlugValidation.valid}
                aria-describedby={
                  cloudSlugValidation.reason === "TAKEN"
                    ? "cloud-project-slug-error"
                    : undefined
                }
                placeholder="project-slug"
                className="rounded-md border border-input bg-background/50 px-3 py-2 text-sm"
              />
              {sync.form.cloudSlug && cloudCreateInput.slug !== sync.form.cloudSlug.trim() && (
                <p className="text-xs text-muted-foreground">{t("Slug sẽ dùng:", "Slug to use:")} {cloudCreateInput.slug || t("chưa hợp lệ", "invalid")}</p>
              )}
              <InlineNotice
                show={cloudSlugValidation.reason === "TAKEN"}
                tone="error"
                visibleClassName="mt-1"
              >
                <span id="cloud-project-slug-error">
                  {t(
                    "Slug này đã được một dự án khác của bạn sử dụng trên đám mây.",
                    "This slug is already used by another one of your Cloud projects.",
                  )}
                </span>
              </InlineNotice>
              <button
                type="button"
                onClick={() => {
                  const linkedElsewhere = Boolean(
                    sync.local && sync.linkedCloudProjectId,
                  );
                  if (
                    linkedElsewhere &&
                    !window.confirm(
                      t(
                        "Bản cục bộ đang liên kết với một Cloud project khác. Tạo dự án mới và chuyển đích đồng bộ sang dự án đó? Các mốc đồng bộ cũ sẽ được bỏ, bạn sẽ xem preview và tự quyết định mọi khác biệt trước khi đồng bộ.",
                        "This Local Workspace is linked to a different Cloud project. Create a new project and switch its sync target to it? Old sync baselines are dropped, so you review every difference in the preview before syncing.",
                      ),
                    )
                  ) {
                    return;
                  }
                  void sync.actions.createCloud({ rebind: linkedElsewhere });
                }}
                disabled={Boolean(sync.busy) || sync.cloudLoading || !cloudSlugValidation.valid}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-sm hover:bg-card/60 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />{" "}
                {sync.local
                  ? t("Tạo và kết nối", "Create and connect")
                  : t("Tạo dự án trên đám mây", "Create Cloud project")}
              </button>
            </div>
            </details>
          </>
        )}
      </div>

      {sync.cloudProject ? (
        <div className="xl:col-span-2">
          <SecondaryInfoButton label={t("Kết nối GitHub / Notion (tùy chọn)", "GitHub / Notion connections (optional)")} onClick={() => setIntegrationsOpen(true)} />
          <SecondaryInfoDrawer
            open={integrationsOpen}
            onClose={() => setIntegrationsOpen(false)}
            title={t("Kết nối đồng bộ tùy chọn", "Optional sync integrations")}
            wide
          >
      <section className="xianxia-panel grid gap-3 p-4 xl:col-span-2">
        <div>
          <h2 className="font-semibold">
            {t("Kết nối đồng bộ tùy chọn", "Optional sync integrations")}
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            {t(
              "Chọn repository GitHub hoặc trang gốc Notion cho dự án này. Sau khi lưu ràng buộc, luồng Preview → Đồng bộ hai chiều sẽ xuất hiện trong từng trang.",
              "Choose a GitHub repository or Notion root page for this project. After saving the binding, the two-way Preview → Sync flow is available on each provider page.",
            )}
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-background/25 p-3">
            <Github className="h-5 w-5 shrink-0 text-foreground" />
            <div className="min-w-0 flex-1">
              <div className="font-medium">GitHub</div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t(
                  "Kết nối tài khoản, chọn repository rồi preview và đồng bộ hai chiều với Cloud.",
                  "Connect an account, choose a repository, then preview and sync both directions with Cloud.",
                )}
              </p>
            </div>
            <AppLink
              href={`/settings/github-mcp${selectedCloudProjectQuery}`}
              className="inline-flex shrink-0 items-center gap-2 rounded-md border border-border px-3 py-2 text-xs hover:bg-card/60"
            >
              <Link2 className="h-3.5 w-3.5" />
              {t("Đồng bộ Cloud ↔ GitHub", "Sync Cloud ↔ GitHub")}
            </AppLink>
          </div>
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-background/25 p-3">
            <Blocks className="h-5 w-5 shrink-0 text-foreground" />
            <div className="min-w-0 flex-1">
              <div className="font-medium">Notion</div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t(
                  "Kết nối workspace, chọn trang gốc rồi preview và đồng bộ hai chiều với Cloud.",
                  "Connect a workspace, choose a root page, then preview and sync both directions with Cloud.",
                )}
              </p>
            </div>
            <AppLink
              href={`/settings/notion-sync${selectedCloudProjectQuery}`}
              className="inline-flex shrink-0 items-center gap-2 rounded-md border border-border px-3 py-2 text-xs hover:bg-card/60"
            >
              <Link2 className="h-3.5 w-3.5" />
              {t("Đồng bộ Cloud ↔ Notion", "Sync Cloud ↔ Notion")}
            </AppLink>
          </div>
        </div>
      </section>
                </SecondaryInfoDrawer>
        </div>
      ) : null}
    </section>
  );
}
