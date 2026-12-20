import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Cloud, FolderSearch, ShieldCheck, UsersRound } from "lucide-react";
import type { useWorkspaceSyncController } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSyncController";
import { AdminProjectFilters } from "@/modules/workspace-sync/presentation/components/AdminProjectFilters";
import { AdminOwnershipDrawer } from "@/modules/workspace-sync/presentation/components/AdminOwnershipDrawer";
import {
  filterAdminProjects,
  getOwnershipAction,
  pendingOwnerTransferFor,
  type AdminProjectFilters as Filters,
} from "@/modules/workspace-sync/presentation/domain/admin-project-registry-policy.mjs";
import {
  PROJECTS_PAGE_SIZE,
  useAdminProjectRegistryPagination,
} from "@/modules/workspace-sync/presentation/hooks/useAdminProjectRegistryPagination";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";
import { ListPagination } from "@/shared/presentation/ListPagination";

type SyncController = ReturnType<typeof useWorkspaceSyncController>;

export function AdminProjectRegistryPanel({ sync }: { sync: SyncController }) {
  const { t } = useUiLanguage();
  const [filters, setFilters] = useState<Filters>({ query: "", ownership: "all", status: "all" });
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const statuses = useMemo(() => [...new Set(sync.adminProjects.map((project) => project.status))].sort(), [sync.adminProjects]);
  const filteredProjects = useMemo(() => filterAdminProjects(sync.adminProjects, filters), [sync.adminProjects, filters]);
  const { projectsPage, setProjectsPage, visibleProjects } =
    useAdminProjectRegistryPagination(filteredProjects, []);

  useEffect(() => { setProjectsPage(1); }, [filters, setProjectsPage]);

  const selectedProject = sync.adminProjects.find((project) => project.id === selectedProjectId);
  const pendingTransfers = sync.adminOwnerTransferRequests.filter((request) => request.status === "PENDING");

  function openProject(id: string) {
    sync.form.setClaimRef(id);
    sync.form.setClaimOwnerUserId("");
    setSelectedProjectId(id);
  }

  function closeProject() {
    const previousId = selectedProjectId;
    setSelectedProjectId(null);
    if (previousId) requestAnimationFrame(() => document.getElementById(`manage-owner-${previousId}`)?.focus());
  }

  return (
    <section className="mt-7" aria-labelledby="admin-registry-title">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="editorial-kicker">{t("Danh mục đám mây", "Cloud registry")}</div>
          <h2 id="admin-registry-title" className="mt-2 text-lg font-semibold text-foreground">
            {t("Danh sách dự án & chủ sở hữu", "Projects & ownership registry")}
          </h2>
          <p className="mt-2 max-w-2xl text-xs leading-5 text-muted-foreground">
            {t(
              "Chọn một dự án để gán chủ nếu chưa có; dự án đã có chủ chỉ được gửi yêu cầu chuyển quyền.",
              "Choose a project to assign an owner if unclaimed; owned projects can only request a transfer.",
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
          <span className="rounded-full border border-border px-3 py-1.5">
            {sync.adminProjects.length} {t("dự án", "projects")}
          </span>
          <span className="rounded-full border border-border px-3 py-1.5">
            {sync.ownerlessProjects.length} {t("chưa có chủ", "ownerless")}
          </span>
          <span className="rounded-full border border-border px-3 py-1.5">
            {pendingTransfers.length} {t("chờ chuyển quyền", "pending transfers")}
          </span>
        </div>
      </div>

      <AdminProjectFilters filters={filters} statuses={statuses} onChange={setFilters} />
      <div className="mt-3 flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span role="status">
          {t(`Tìm thấy ${filteredProjects.length} / ${sync.adminProjects.length} dự án`, `${filteredProjects.length} / ${sync.adminProjects.length} projects`)}
        </span>
        <span>{t("Lọc trên toàn danh mục đã tải", "Filtering loaded registry")}</span>
      </div>

      {sync.cloudLoading && sync.adminProjects.length === 0 ? (
        <div role="status" className="mt-4 rounded-lg border border-border px-6 py-10 text-sm text-muted-foreground">
          {t("Đang tải danh sách dự án…", "Loading project registry…")}
        </div>
      ) : visibleProjects.length ? (
        <>
          <div className="mt-4 divide-y divide-border rounded-lg border border-border">
            {visibleProjects.map((project) => {
              const pending = pendingOwnerTransferFor(project.id, sync.adminOwnerTransferRequests);
              const action = getOwnershipAction(project);
              return (
                <article key={project.id}
                  className="grid min-w-0 gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,.65fr)_auto] sm:items-center">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md border border-primary/20 bg-primary/5 text-primary">
                      <Cloud className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-foreground">{project.name}</h3>
                      <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">{project.slug} · {project.id}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t("Trạng thái", "Status")}: {localizeUiEnum(project.status, t)}
                      </p>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-xs text-muted-foreground">
                      <UsersRound className="h-4 w-4 shrink-0 text-primary" />
                      {t("Tác giả", "Owner")}
                    </p>
                    <p className="mt-1 break-all text-sm font-medium text-foreground">
                      {project.ownerDisplayName || project.ownerEmail || project.ownerUserId || t("Chưa gán tác giả", "Unassigned")}
                    </p>
                    {pending ? <p className="mt-2 text-xs text-primary">{t("Đang chờ tác giả chấp thuận", "Awaiting current author consent")}</p> : null}
                  </div>
                  <button
                    type="button"
                    id={`manage-owner-${project.id}`}
                    onClick={() => openProject(project.id)}
                    className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-md border border-border px-3 text-xs font-semibold text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {action === "assign" ? <ShieldCheck className="h-4 w-4" /> : <ArrowLeftRight className="h-4 w-4" />}
                    {action === "assign" ? t("Gán chủ", "Assign owner") : t("Quản lý chuyển quyền", "Manage transfer")}
                  </button>
                </article>
              );
            })}
          </div>
          <ListPagination
            page={projectsPage}
            pageSize={PROJECTS_PAGE_SIZE}
            totalItems={filteredProjects.length}
            onPageChange={setProjectsPage}
          />
        </>
      ) : (
        <div className="mt-4 grid min-h-40 place-items-center rounded-lg border border-dashed border-border px-6 py-10 text-center">
          <FolderSearch className="mb-2 h-6 w-6 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {sync.adminProjects.length
              ? t("Không tìm thấy dự án phù hợp bộ lọc.", "No projects match these filters.")
              : t("Chưa có dự án trên đám mây.", "No Cloud projects found.")}
          </p>
        </div>
      )}

      {selectedProject ? (
        <AdminOwnershipDrawer key={selectedProject.id} project={selectedProject} sync={sync} onClose={closeProject} />
      ) : null}
    </section>
  );
}
