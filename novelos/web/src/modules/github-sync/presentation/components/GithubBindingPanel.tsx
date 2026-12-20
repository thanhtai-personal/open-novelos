import type { ReactNode } from "react";
import { ExternalLink, GitBranch, ShieldCheck } from "lucide-react";
import {
  CREATE_REPOSITORY_OPTION,
  type GithubMcpSettingsController,
} from "@/modules/github-sync/presentation/hooks/useGithubMcpSettings";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { githubRepositoryEditorUrl } from "@/modules/github-sync/domain/github-repository-editor-url.mjs";

export function GithubBindingPanel({
  controller,
}: {
  controller: GithubMcpSettingsController;
}) {
  const { t } = useUiLanguage();
  const editorUrl = githubRepositoryEditorUrl(controller.binding);
  const {
    binding,
    branch,
    busy,
    projectId,
    projects,
    repositories,
    repositorySelection,
    rootPath,
    selectedRepository,
    creatingRepository,
    newRepositoryDescription,
    newRepositoryIsPrivate,
    newRepositoryName,
  } = controller;

  return (
    <section className="xianxia-panel min-w-0 overflow-hidden">
      <div className="flex items-center gap-3 border-b border-border px-4 py-4 sm:px-5">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-jade/20 bg-jade/10">
          <GitBranch className="h-4 w-4 text-jade" />
        </div>
        <div>
          <div className="editorial-section-label">
            {t("KHO LƯU TRỮ DỰ ÁN", "PROJECT REPOSITORY")}
          </div>
          <h2 className="mt-1 font-semibold text-foreground">
            {t("Ràng buộc project", "Project binding")}
          </h2>
        </div>
      </div>
      <div className="grid gap-4 px-4 py-5 sm:px-5 md:grid-cols-2">
        <Field label={t("Cloud project", "Cloud project")}>
          <select
            value={projectId}
            onChange={(event) => controller.selectProject(event.target.value)}
            className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t("Repository", "Repository")}>
          <select
            value={repositorySelection}
            disabled={Boolean(busy)}
            onChange={(event) =>
              controller.selectRepository(event.target.value)
            }
            className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">
              {t("Chọn repository", "Select repository")}
            </option>
            {repositories.map((repository) => (
              <option key={repository.id} value={repository.id}>
                {repository.fullName}
                {repository.canPush ? "" : " · read-only"}
              </option>
            ))}
            <option value={CREATE_REPOSITORY_OPTION}>
              {t("＋ Tạo repository mới…", "＋ Create a new repository…")}
            </option>
          </select>
        </Field>
        <Field label={t("Branch", "Branch")}>
          <input
            value={branch}
            onChange={(event) => controller.setBranch(event.target.value)}
            className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
          />
        </Field>
        <Field label={t("Thư mục gốc (tùy chọn)", "Root path (optional)")}>
          <input
            value={rootPath}
            onChange={(event) => controller.setRootPath(event.target.value)}
            placeholder="stories/my-novel"
            className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
          />
        </Field>
      </div>
      {creatingRepository ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void controller.createRepository();
          }}
          className="mx-4 mb-5 grid gap-3 rounded-md border border-border bg-background/30 p-4 sm:mx-5 md:max-w-2xl"
        >
          <div>
            <h3 className="text-sm font-semibold">
              {t("Tạo repository mới", "Create a new repository")}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {t(
                "Repository được tạo trong tài khoản GitHub đang kết nối và khởi tạo README để có branch đồng bộ.",
                "The repository is created in the connected GitHub account and initialized with a README so it has a sync branch.",
              )}
            </p>
          </div>
          <Field label={t("Tên repository", "Repository name")}>
            <input
              required
              minLength={1}
              maxLength={100}
              value={newRepositoryName}
              onChange={(event) =>
                controller.setNewRepositoryName(event.target.value)
              }
              autoFocus
              className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
            />
          </Field>
          <Field label={t("Mô tả (tùy chọn)", "Description (optional)")}>
            <input
              maxLength={350}
              value={newRepositoryDescription}
              onChange={(event) =>
                controller.setNewRepositoryDescription(event.target.value)
              }
              className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
            />
          </Field>
          <Field label={t("Quyền riêng tư", "Visibility")}>
            <select
              value={newRepositoryIsPrivate ? "private" : "public"}
              onChange={(event) =>
                controller.setNewRepositoryIsPrivate(
                  event.target.value === "private",
                )
              }
              className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="private">{t("Riêng tư", "Private")}</option>
              <option value="public">{t("Công khai", "Public")}</option>
            </select>
          </Field>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={!newRepositoryName.trim() || Boolean(busy)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-40"
            >
              {busy === "create-repository"
                ? t("Đang tạo…", "Creating…")
                : t("Tạo repository", "Create repository")}
            </button>
            <button
              type="button"
              onClick={() => controller.selectRepository("")}
              disabled={Boolean(busy)}
              className="min-h-11 rounded-md border border-border px-4 text-sm disabled:opacity-40"
            >
              {t("Hủy", "Cancel")}
            </button>
          </div>
        </form>
      ) : null}
      <div className="flex flex-wrap items-center gap-3 border-t border-border px-4 py-4 sm:px-5">
        <button
          type="button"
          onClick={() => void controller.bind()}
          disabled={
            !projectId ||
            !controller.repositoryId ||
            !branch.trim() ||
            Boolean(busy)
          }
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-40 sm:w-auto"
        >
          <ShieldCheck className="h-4 w-4" />
          {t("Lưu ràng buộc", "Save binding")}
        </button>
        {binding ? (
          <span className="min-w-0 break-all text-xs leading-5 text-muted-foreground">
            {binding.repository} · {binding.branch}
            {binding.rootPath ? ` · /${binding.rootPath}` : ""} ·{" "}
            {binding.canPush
              ? t("có quyền push", "push enabled")
              : t("chỉ đọc", "read-only")}
          </span>
        ) : null}
        {binding && editorUrl ? (
          <a
            href={editorUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-md border border-jade/30 bg-jade/10 px-3 text-xs font-medium text-jade hover:bg-jade/15 sm:w-auto"
          >
            {t("Mở editor GitHub", "Open GitHub editor")}
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        ) : null}
        {selectedRepository && !selectedRepository.canPush ? (
          <span className="text-xs text-amber-200">
            {t(
              "Repo này sẽ cần Plugin fallback khi ghi.",
              "This repository will need Plugin fallback for writes.",
            )}
          </span>
        ) : null}
      </div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-xs text-muted-foreground">
      <span>{label}</span>
      {children}
    </label>
  );
}
