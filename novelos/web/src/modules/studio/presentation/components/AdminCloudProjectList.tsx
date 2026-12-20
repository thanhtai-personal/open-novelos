import { Cloud, Search, ShieldCheck, UsersRound } from "lucide-react";
import { useState } from "react";
import { SecondaryInfoButton, SecondaryInfoDrawer } from "@/shared/presentation/SecondaryInfoDrawer";
import type { CloudWorkspaceSummary } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { statusLabel } from "@/modules/studio/presentation/utils/studio-formatters";
import { AnimatedReveal } from "@/shared/presentation/AnimatedReveal";
import { LoadingView } from "@/shared/presentation/LoadingView";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function AdminCloudProjectList({
  loading,
  projects,
}: {
  loading: boolean;
  projects: CloudWorkspaceSummary[];
}) {
  const { language, t } = useUiLanguage();
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [selected, setSelected] = useState<CloudWorkspaceSummary | null>(null);
  const statuses = [...new Set(projects.map((project) => project.status))];
  const term = query.trim().toLowerCase();
  const visible = projects.filter((project) =>
    (statusFilter === "all" || project.status === statusFilter) &&
    (!term || project.name.toLowerCase().includes(term) || project.slug.toLowerCase().includes(term) ||
      (project.ownerDisplayName ?? "").toLowerCase().includes(term) ||
      (project.ownerEmail ?? "").toLowerCase().includes(term)));

  return (
    <>
      <AnimatedReveal show={loading}>
        <LoadingView
          className="mt-6 min-h-64 rounded-2xl border border-border bg-card/50"
          message={t(
            "Đang tải toàn bộ project Cloud…",
            "Loading all Cloud projects…",
          )}
        />
      </AnimatedReveal>

      <AnimatedReveal show={!loading}>
        <div className="sticky top-16 z-30 -mx-1 mt-4 flex items-center gap-2 bg-background/95 px-1 py-2 backdrop-blur">
          <label className="relative block min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={query} onChange={(event) => setQuery(event.target.value)}
              placeholder={t("Tìm dự án, slug hoặc tác giả…", "Search project, slug or author…")}
              aria-label={t("Tìm dự án", "Search projects")}
              className="h-11 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm text-foreground outline-none focus:border-jade/60" />
          </label>
          <SecondaryInfoButton label={t("Bộ lọc", "Filters")}
            badge={statusFilter !== "all" ? t("1 đang bật", "1 on") : undefined}
            onClick={() => setFilterOpen(true)} />
        </div>
        <section className="xianxia-panel mt-2 p-4 sm:p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-end">
            <div>
              <div className="editorial-section-label">
                {t("Đám mây · Chỉ xem", "Cloud · Read only")}
              </div>
              <h2 className="xianxia-literary mt-2 text-2xl text-foreground sm:text-3xl">
                {t("Toàn bộ dự án trên đám mây", "All Cloud projects")}
              </h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                {t(
                  "Admin chỉ xem thông tin cơ bản của project và không thể mở nội dung chi tiết từ danh sách này.",
                  "Admins can view basic project information but cannot open project details from this list.",
                )}
              </p>
            </div>
            <span className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[.1em] text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" />
              {visible.length}/{projects.length} {t("dự án", "projects")}
            </span>
          </div>

          {visible.length === 0 ? (
            <div className="grid min-h-48 place-items-center px-6 text-center text-sm text-muted-foreground">
              {projects.length === 0
                ? t("Chưa có dự án trên đám mây.", "No Cloud projects yet.")
                : t("Không có dự án nào khớp tìm kiếm / bộ lọc hiện tại.", "No project matches the current search / filters.")}
            </div>
          ) : (
            <div className="grid gap-3 pt-5 md:grid-cols-2 xl:grid-cols-3">
              {visible.map((project) => (
                <article
                  key={project.id}
                  className="rounded-xl border border-border bg-background/55 p-4"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-primary/20 bg-primary/[.05]">
                      <Cloud className="h-4 w-4 text-primary" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-foreground">
                        {project.name}
                      </h3>
                      <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">
                        {project.slug}
                      </p>
                    </div>
                  </div>

                  <dl className="mt-4 grid gap-2 border-t border-border pt-4 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">
                        {t("Trạng thái", "Status")}
                      </dt>
                      <dd className="font-medium text-foreground">
                        {statusLabel(project.status, language)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="inline-flex items-center gap-1.5 text-muted-foreground">
                        <UsersRound className="h-3.5 w-3.5 text-jade" />
                        {t("Tác giả", "Author")}
                      </dt>
                      <dd className="max-w-[65%] truncate font-medium text-foreground">
                        {project.ownerDisplayName ||
                          project.ownerEmail ||
                          t("Chưa gán", "Unassigned")}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">
                        {t("Cập nhật", "Updated")}
                      </dt>
                      <dd className="font-mono text-[11px] text-muted-foreground">
                        {new Date(project.updatedAt).toLocaleDateString()}
                      </dd>
                    </div>
                  </dl>

                  <button type="button" onClick={() => setSelected(project)} aria-haspopup="dialog"
                    className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-md border border-border px-3 text-sm font-medium text-foreground hover:bg-secondary/60">
                    {t("Chi tiết", "Details")}
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      </AnimatedReveal>
      <SecondaryInfoDrawer open={filterOpen} onClose={() => setFilterOpen(false)}
        title={t("Bộ lọc dự án", "Project filters")}
        description={t("Lọc theo trạng thái. Tìm kiếm vẫn dính trên danh sách.", "Filter by status. Search stays pinned above the list.")}>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={statusFilter === "all"} onClick={() => setStatusFilter("all")}
            className={`inline-flex min-h-11 items-center rounded-md border px-3 text-sm ${statusFilter === "all" ? "border-jade/50 bg-jade/10 font-semibold text-jade" : "border-border text-foreground hover:bg-secondary/60"}`}>
            {t(`Tất cả (${projects.length})`, `All (${projects.length})`)}
          </button>
          {statuses.map((status) => (
            <button key={status} type="button" aria-pressed={statusFilter === status} onClick={() => setStatusFilter(status)}
              className={`inline-flex min-h-11 items-center rounded-md border px-3 text-sm ${statusFilter === status ? "border-jade/50 bg-jade/10 font-semibold text-jade" : "border-border text-foreground hover:bg-secondary/60"}`}>
              {statusLabel(status, language)} ({projects.filter((project) => project.status === status).length})
            </button>
          ))}
        </div>
        {statusFilter !== "all" ? (
          <button type="button" onClick={() => setStatusFilter("all")}
            className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-md border border-border px-3 text-sm font-medium text-foreground hover:bg-secondary/60">
            {t("Xóa bộ lọc", "Clear filters")}
          </button>
        ) : null}
      </SecondaryInfoDrawer>
      <SecondaryInfoDrawer open={Boolean(selected)} onClose={() => setSelected(null)}
        title={selected?.name ?? t("Chi tiết dự án", "Project details")}
        description={t("Metadata quản trị — admin không mở nội dung chi tiết từ danh sách này.", "Admin metadata — admins cannot open project content from this list.")}>
        {selected ? (
          <dl className="grid gap-3 text-sm">
            {([
              [t("Slug", "Slug"), selected.slug],
              [t("Trạng thái", "Status"), statusLabel(selected.status, language)],
              [t("Tác giả", "Author"), selected.ownerDisplayName || selected.ownerEmail || t("Chưa gán", "Unassigned")],
              [t("Cập nhật", "Updated"), new Date(selected.updatedAt).toLocaleString()],
              ["ID", selected.id],
            ] as const).map(([label, value]) => (
              <div key={label} className="flex items-start justify-between gap-4 border-b border-border pb-3">
                <dt className="shrink-0 text-muted-foreground">{label}</dt>
                <dd className="min-w-0 break-all text-right font-medium text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </SecondaryInfoDrawer>
    </>
  );
}
