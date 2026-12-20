import {
  ArrowRight,
  Cloud,
  Search,
  FolderGit2,
  HardDrive,
  Lightbulb,
  Plus,
} from "lucide-react";
import type { ProjectListItem } from "@/modules/studio/presentation/hooks/useProjects";
import { authorProjectActionHref } from "@/modules/studio/domain/author-project-navigation";
import { statusLabel } from "@/modules/studio/presentation/utils/studio-formatters";
import { AnimatedReveal } from "@/shared/presentation/AnimatedReveal";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { LoadingView } from "@/shared/presentation/LoadingView";
import novelOsMark from "@/assets/brand/novelos-mark.png";
import { useState } from "react";
import { SecondaryInfoButton, SecondaryInfoDrawer } from "@/shared/presentation/SecondaryInfoDrawer";

export function ProjectHomeContent({
  loading,
  projects,
  localCount,
  cloudCount,
  featured,
}: {
  loading: boolean;
  projects: ProjectListItem[];
  localCount: number;
  cloudCount: number;
  featured: ProjectListItem | undefined;
}) {
  const { language, t } = useUiLanguage();
  const otherProjects = projects.filter((project) => project !== featured);
  const [storageOpen, setStorageOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<"all" | "local" | "cloud">("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const statuses = [...new Set(projects.map((project) => project.status))];
  const activeFilterCount = (sourceFilter !== "all" ? 1 : 0) + (statusFilter !== "all" ? 1 : 0);
  const matches = (project: ProjectListItem) =>
    (sourceFilter === "all" || project.source === sourceFilter) &&
    (statusFilter === "all" || project.status === statusFilter) &&
    (!term || project.name.toLowerCase().includes(term) || (project.description ?? "").toLowerCase().includes(term));
  const visibleFeatured = featured && matches(featured) ? featured : undefined;
  const visibleOthers = otherProjects.filter(matches);
  return (
    <>
      <AnimatedReveal show={loading}>
        <LoadingView
          className="mt-6 min-h-64 rounded-2xl border border-border bg-card/50"
          message={t("Đang tải danh sách dự án…", "Loading your projects…")}
        />
      </AnimatedReveal>

      <AnimatedReveal show={!loading}>
        {projects.length === 0 ? (
          <div className="xianxia-panel mt-6 grid min-h-72 place-items-center p-8 text-center">
            <div className="max-w-md">
              <img
                src={novelOsMark}
                alt=""
                width={52}
                height={52}
                loading="lazy"
                className="mx-auto h-13 w-13 object-contain opacity-80"
              />
              <h2 className="xianxia-literary mt-5 text-3xl text-foreground">
                {t("Thư các còn trống", "The library is still empty")}
              </h2>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                {t(
                  "Bạn có thể tạo project Local/Cloud mới hoặc ghi lại ý tưởng trước khi bắt đầu một project.",
                  "Create a new Local/Cloud project or capture an idea before starting a project.",
                )}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <AppLink
                  href="/workspace-sync?create=local"
                  className="xianxia-primary-action inline-flex min-h-10 items-center gap-2 px-4 text-sm font-semibold"
                >
                  <HardDrive className="h-4 w-4" />
                  {t("Tạo Local Workspace", "Create Local Workspace")}
                </AppLink>
                <AppLink
                  href="/workspace-sync?create=cloud"
                  className="xianxia-toolbar-control inline-flex min-h-10 items-center gap-2 px-4 text-sm"
                >
                  <Cloud className="h-4 w-4" />
                  {t("Tạo trên Cloud", "Create on Cloud")}
                </AppLink>
                <AppLink
                  href="/ideas?create=1"
                  className="xianxia-toolbar-control inline-flex min-h-10 items-center gap-2 px-4 text-sm"
                >
                  <Lightbulb className="h-4 w-4" />
                  {t("Tạo ý tưởng", "Create idea")}
                </AppLink>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="sticky top-16 z-30 -mx-1 flex items-center gap-2 bg-background/95 px-1 py-2 backdrop-blur">
              <label className="relative block min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t("Tìm truyện theo tên…", "Search stories by name…")}
                  aria-label={t("Tìm truyện", "Search stories")}
                  className="h-11 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm text-foreground outline-none focus:border-jade/60"
                />
              </label>
              <SecondaryInfoButton
                label={t("Bộ lọc", "Filters")}
                badge={activeFilterCount ? t(`${activeFilterCount} đang bật`, `${activeFilterCount} on`) : undefined}
                onClick={() => setFilterOpen(true)}
              />
            </div>
            {(term || activeFilterCount > 0) && !visibleFeatured && visibleOthers.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {t("Không có truyện nào khớp tìm kiếm / bộ lọc hiện tại.", "No story matches the current search / filters.")}
              </p>
            ) : null}
            <section className="flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-border py-2.5 text-sm" aria-label={t("Số dự án", "Project counts")}>
              <span><b className="text-foreground">{projects.length}</b> <span className="text-muted-foreground">{t("tổng thế giới", "story worlds")}</span></span>
              <span><b className="text-jade">{localCount}</b> <span className="text-muted-foreground">{t("Cục bộ", "Local")}</span></span>
              <span><b className="text-indigo-300">{cloudCount}</b> <span className="text-muted-foreground">{t("Đám mây", "Cloud")}</span></span>
              <span className="ml-auto">
                <SecondaryInfoButton label={t("⋯ Ranh giới Local ↔ Cloud", "⋯ Local ↔ Cloud boundary")} onClick={() => setStorageOpen(true)} />
              </span>
            </section>

            {visibleFeatured ? (
              <AppLink
                href={authorProjectActionHref(visibleFeatured, "write")}
                className="project-feature-card group"
              >
                <div className="project-feature-card__art" aria-hidden="true">
                  <div className="project-feature-card__moon" />
                  <div className="project-feature-card__ridge" />
                </div>
                <div className="project-feature-card__content">
                  <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-[.12em]">
                    <span
                      className={
                        visibleFeatured.source === "local"
                          ? "text-jade"
                          : "text-indigo-300"
                      }
                    >
                      {visibleFeatured.source === "local" ? t("Cục bộ", "Local") : t("Đám mây", "Cloud")}
                    </span>
                    <span className="text-muted-foreground">/</span>
                    <span className="text-muted-foreground">
                      {statusLabel(visibleFeatured.status, language)}
                    </span>
                  </div>
                  <div className="mt-3 max-w-3xl">
                    <div className="editorial-section-label">
                      {t("Tiếp tục tác phẩm", "Continue current work")}
                    </div>
                    <h2 className="xianxia-literary mt-2 text-2xl font-medium tracking-[-.02em] text-foreground sm:text-3xl">
                      {visibleFeatured.name}
                    </h2>
                    <p className="mt-2 line-clamp-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                      {visibleFeatured.description ||
                        t(
                          "Mở lại dàn ý, bản thảo, canon và các quyết định review của thế giới này.",
                          "Return to the outline, manuscript, canon, and review decisions for this story world.",
                        )}
                    </p>
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <span className="xianxia-primary-action inline-flex h-11 items-center gap-2 px-5 text-sm font-semibold">
                      {t("Tiếp tục", "Continue")}
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                    <span className="inline-flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                      <FolderGit2 className="h-4 w-4 shrink-0" />
                      <span className="truncate">{visibleFeatured.locationLabel}</span>
                    </span>
                  </div>
                </div>
              </AppLink>
            ) : null}

            {visibleOthers.length ? (
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <div className="editorial-section-label">
                      {t("Các tác phẩm khác", "Other works")}
                    </div>
                    <h2 className="mt-1 text-lg font-semibold text-foreground">
                      {t("Thư các của bạn", "Your library")}
                    </h2>
                  </div>
                  <span className="font-mono text-[11px] uppercase tracking-[.1em] text-muted-foreground">
                    {visibleOthers.length} {t("dự án", "projects")}
                  </span>
                </div>
                <div className="project-library-grid">
                  {visibleOthers.map((project) => (
                    <AppLink
                      key={`${project.source}:${project.id}`}
                      href={project.href}
                      className="project-library-card group"
                    >
                      <div
                        className="project-library-card__art"
                        aria-hidden="true"
                      >
                        {project.source === "local" ? (
                          <HardDrive className="h-5 w-5" />
                        ) : (
                          <Cloud className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center justify-between gap-3">
                          <span
                            className={
                              project.source === "local"
                                ? "font-mono text-[10px] uppercase tracking-[.12em] text-jade"
                                : "font-mono text-[10px] uppercase tracking-[.12em] text-indigo-300"
                            }
                          >
                            {project.source}
                          </span>
                          <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-jade" />
                        </div>
                        <h3 className="mt-2 truncate text-base font-semibold text-foreground">
                          {project.name}
                        </h3>
                        <p className="mt-1 line-clamp-1 text-xs leading-5 text-muted-foreground">
                          {project.description ||
                            t(
                              "NovelOS story workspace.",
                              "NovelOS story workspace.",
                            )}
                        </p>
                        <div className="mt-2 truncate font-mono text-[10px] uppercase tracking-[.08em] text-muted-foreground/70">
                          {statusLabel(project.status, language)}
                        </div>
                      </div>
                    </AppLink>
                  ))}
                </div>
              </section>
            ) : null}

            <SecondaryInfoDrawer
              open={filterOpen}
              onClose={() => setFilterOpen(false)}
              title={t("Bộ lọc truyện", "Story filters")}
              description={t("Lọc theo nguồn lưu trữ và trạng thái. Tìm kiếm theo tên vẫn dính trên danh sách.", "Filter by storage source and status. Name search stays pinned above the list.")}
            >
              <div className="grid gap-5">
                <fieldset>
                  <legend className="text-sm font-semibold text-foreground">{t("Nguồn", "Source")}</legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {([
                      ["all", t(`Tất cả (${projects.length})`, `All (${projects.length})`)],
                      ["local", `Local (${localCount})`],
                      ["cloud", `Cloud (${cloudCount})`],
                    ] as const).map(([value, label]) => (
                      <button key={value} type="button" aria-pressed={sourceFilter === value}
                        onClick={() => setSourceFilter(value)}
                        className={`inline-flex min-h-11 items-center rounded-md border px-3 text-sm ${sourceFilter === value ? "border-jade/50 bg-jade/10 font-semibold text-jade" : "border-border text-foreground hover:bg-secondary/60"}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="text-sm font-semibold text-foreground">{t("Trạng thái", "Status")}</legend>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" aria-pressed={statusFilter === "all"}
                      onClick={() => setStatusFilter("all")}
                      className={`inline-flex min-h-11 items-center rounded-md border px-3 text-sm ${statusFilter === "all" ? "border-jade/50 bg-jade/10 font-semibold text-jade" : "border-border text-foreground hover:bg-secondary/60"}`}>
                      {t("Tất cả", "All")}
                    </button>
                    {statuses.map((status) => (
                      <button key={status} type="button" aria-pressed={statusFilter === status}
                        onClick={() => setStatusFilter(status)}
                        className={`inline-flex min-h-11 items-center rounded-md border px-3 text-sm ${statusFilter === status ? "border-jade/50 bg-jade/10 font-semibold text-jade" : "border-border text-foreground hover:bg-secondary/60"}`}>
                        {statusLabel(status, language)}
                      </button>
                    ))}
                  </div>
                </fieldset>
                {activeFilterCount > 0 ? (
                  <button type="button"
                    onClick={() => { setSourceFilter("all"); setStatusFilter("all"); }}
                    className="inline-flex min-h-11 items-center justify-center rounded-md border border-border px-3 text-sm font-medium text-foreground hover:bg-secondary/60">
                    {t("Xóa bộ lọc", "Clear filters")}
                  </button>
                ) : null}
              </div>
            </SecondaryInfoDrawer>
            <SecondaryInfoDrawer
              open={storageOpen}
              onClose={() => setStorageOpen(false)}
              title={t("Ranh giới lưu trữ Local ↔ Cloud", "Local ↔ Cloud storage boundary")}
            >
              <section className="project-storage-note">
                <div>
                  <div className="editorial-section-label">
                    {t("Ranh giới lưu trữ", "Storage boundary")}
                  </div>
                  <h2 className="xianxia-literary mt-2 text-2xl text-foreground">
                    Local ↔ Cloud
                  </h2>
                  <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
                    {t(
                      "Hai mode hoạt động song song và độc lập. Sync chỉ xảy ra khi tác giả chủ động liên kết và thực thi.",
                      "Both modes operate independently in parallel. Sync occurs only when the author explicitly links and executes it.",
                    )}
                  </p>
                </div>
                <AppLink
                  href="/workspace-sync"
                  className="xianxia-toolbar-control inline-flex h-10 items-center gap-2 px-4 text-sm"
                >
                  <Plus className="h-4 w-4 rotate-45" />
                  {t("Quản lý đồng bộ", "Manage sync")}
                </AppLink>
              </section>
            </SecondaryInfoDrawer>
          </div>
        )}
      </AnimatedReveal>
    </>
  );
}

