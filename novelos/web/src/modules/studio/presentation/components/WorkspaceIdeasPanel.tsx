import {
  Bot,
  Cloud,
  HardDrive,
  Loader2,
  Plus,
  RefreshCcw,
  Save,
  Search,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { IdeaPriority, IdeaStatus, IdeaType } from "@/modules/studio/domain/studio.types";
import { useWorkspaceIdeas, type WorkspaceIdeaScope } from "@/modules/studio/presentation/hooks/useWorkspaceIdeas";
import { ideaStatusLabel, ideaTypeLabel } from "@/modules/studio/presentation/utils/ideaLabels";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { formatUiDecimal } from "@/shared/i18n/formatters";
import { AppLink } from "@/shared/presentation/AppLink";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { LoadingView } from "@/shared/presentation/LoadingView";
import { GptFallbackPrompt } from "@/modules/studio/presentation/components/GptFallbackPrompt";
import { SecondaryDrawerButton, StudioSecondaryDrawer } from "@/modules/studio/presentation/components/StudioSecondaryDrawer";

function badge(status: string) {
  if (status === "ADOPTED") return "text-emerald-200";
  if (status === "CANDIDATE") return "text-amber-200";
  if (status === "PARKED") return "text-indigo-200";
  if (status === "REJECTED") return "text-red-200";
  return "text-slate-300";
}

const inputClass = "w-full rounded-md border border-input bg-background/70 px-3 py-2 text-sm outline-none focus:border-jade";
const labelClass = "grid gap-1.5 text-xs font-medium text-muted-foreground";

export function WorkspaceIdeasPanel({ scope = "admin", autoCreate = false }: { scope?: WorkspaceIdeaScope; autoCreate?: boolean }) {
  const ideas = useWorkspaceIdeas(scope);
  const { language, t } = useUiLanguage();
  const autoCreateHandled = useRef(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const {
    filtered, loading, saving, creatingProject, canCreateProject, error, query, setQuery, status, setStatus,
    type, setType, editing, linkedProjectId, createdProject, workflowJob, workflowNotice, fallbackPrompt, setFallbackPrompt, patchEditing, beginCreate,
    beginEdit, closeEditor, load, save, remove, createCloudProject, createLocalProject,
    localWorkspaceSupported, developOutline, constants,
  } = ideas;

  useEffect(() => {
    if (!autoCreate || loading || autoCreateHandled.current) return;
    autoCreateHandled.current = true;
    beginCreate();
  }, [autoCreate, beginCreate, loading]);

  return (
    <div className="workspace-ideas-cinematic min-w-0">
      <div>
        <EditorialPageHeader
          eyebrow={scope === "admin" ? t("Hộp ý tưởng · Ngoài Canon", "Inbox · Outside canon") : t("Ý tưởng cá nhân · Ngoài dự án", "Personal ideas · Outside projects")}
          title={scope === "admin" ? t("Hòm ý tưởng toàn cục", "Global idea inbox") : t("Ý tưởng của tôi", "My ideas")}
          description={scope === "admin"
            ? t("Thu thập và phát triển ý tưởng trước khi đưa vào một dự án. WIDEA không phải Canon.", "Collect and develop ideas before promoting them into a project. WIDEA items are not canon.")
            : t("Ghi lại và quản lý ý tưởng của riêng bạn. Ý tưởng chỉ trở thành dữ liệu dự án sau khi được đưa vào dự án.", "Capture and manage your own ideas. An idea becomes project data only after you move it into a project.")}
          actions={
            <>
            <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-md border border-border bg-secondary px-3 py-2 text-sm hover:bg-accent">
              <RefreshCcw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> {t("Đồng bộ", "Sync")}
            </button>
            <button type="button" onClick={beginCreate} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
              <Plus className="h-4 w-4" /> {t("Thêm ý tưởng", "Add idea")}
            </button>
            </>
          }
        />
      </div>

        {error && <div className="mb-4 rounded-md border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200">{error}</div>}

        <section className="ideas-filter-bar sticky top-0 z-20 mb-4 flex items-center gap-2 bg-background/95 py-2 backdrop-blur">
          <label className="relative block min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Tìm WIDEA, tên, thẻ, dự án...", "Search WIDEA, title, tag, project...")} className={`${inputClass} pl-9`} />
          </label>
          <SecondaryDrawerButton label={t("Bộ lọc", "Filters")} activeCount={(status !== "ALL" ? 1 : 0) + (type !== "ALL" ? 1 : 0)} onClick={() => setFiltersOpen(true)} />
          <StudioSecondaryDrawer open={filtersOpen} title={t("Bộ lọc ý tưởng", "Idea filters")} onClose={() => setFiltersOpen(false)}>
            <div className="grid gap-3">
              <label className={labelClass}>
                {t("Trạng thái", "Status")}
                <select value={status} onChange={(event) => setStatus(event.target.value as typeof status)} className={inputClass}>
                  {constants.statuses.map((value) => <option key={value} value={value}>{ideaStatusLabel(value, language)}</option>)}
                </select>
              </label>
              <label className={labelClass}>
                {t("Loại", "Type")}
                <select value={type} onChange={(event) => setType(event.target.value as typeof type)} className={inputClass}>
                  {constants.types.map((value) => <option key={value} value={value}>{ideaTypeLabel(value, language)}</option>)}
                </select>
              </label>
              {(status !== "ALL" || type !== "ALL") ? (
                <button type="button" onClick={() => { setStatus("ALL" as typeof status); setType("ALL" as typeof type); }} className="min-h-11 rounded-md border border-border px-3 text-sm text-foreground hover:bg-secondary">
                  {t("Xóa bộ lọc", "Clear filters")}
                </button>
              ) : null}
            </div>
          </StudioSecondaryDrawer>
        </section>

        <div>
          <section className="grid content-start gap-2">
            {loading ? <LoadingView size={96} className="min-h-64 border-y border-border/70" message={t("Đang tải ý tưởng…", "Loading ideas…")} /> : null}
            {!loading && !filtered.length && <div className="border-y border-border/70 p-8 text-center text-sm text-muted-foreground">{t("Chưa có ý tưởng chung phù hợp.", "No matching workspace ideas.")}</div>}
            {!loading && filtered.map((row) => (
              <article key={row.id} className="idea-story-card group transition-colors">
                <div className="flex items-start gap-3">
                  <button type="button" onClick={() => beginEdit(row)} className="min-w-0 flex-1 text-left">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">{row.id}</span>
                      <span className={`text-[11px] font-semibold uppercase tracking-[.12em] ${badge(row.status)}`}>{ideaStatusLabel(row.status, language)}</span>
                      <span className="text-[11px] text-muted-foreground">{ideaTypeLabel(row.type, language)} · {row.priority}</span>
                    </div>
                    <h2 className="mt-2 text-base font-semibold text-foreground group-hover:text-jade">{row.title}</h2>
                    <p className="mt-1 line-clamp-2 text-sm leading-6 text-muted-foreground">{row.summary || t("Chưa có tóm tắt.", "No summary yet.")}</p>
                    {row.createdProjectId && <p className="mt-2 text-xs text-jade">{t("Dự án", "Project")}: {row.createdProjectId}</p>}
                  </button>
                  <button type="button" onClick={() => void remove(row)} className="rounded-md p-2 text-muted-foreground hover:bg-red-400/10 hover:text-red-200" aria-label={`Archive ${row.id}`}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            ))}
          </section>

          {editing && (
            <StudioSecondaryDrawer
              open
              wide
              title={scope === "admin" ? t("Biên tập ý tưởng toàn cục", "Edit workspace idea") : t("Biên tập ý tưởng", "Edit idea")}
              subtitle={editing.id || t("WIDEA-MỚI", "WIDEA-NEW")}
              onClose={closeEditor}
            >
            <div className="idea-editor-panel grid content-start gap-4">

              {editing.id && canCreateProject && (
                <div className="rounded-md border border-jade/20 bg-jade/5 p-3">
                  <p className="text-xs leading-5 text-muted-foreground">
                    {t(
                      "Chọn nơi lưu dự án: Cloud để làm việc trực tuyến, hoặc Local Workspace để NovelOS tạo source trong thư mục bạn cấp quyền. Hai nơi không tự đồng bộ với nhau.",
                      "Choose where to store the project: Cloud for online work, or a Local Workspace for source files in a folder you authorize. The two destinations do not sync automatically.",
                    )}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-2">
                    {linkedProjectId ? (
                      <AppLink href={`/projects/${linkedProjectId}`} className="inline-flex items-center gap-2 rounded-md border border-jade/30 px-3 py-2 text-sm font-medium text-jade hover:bg-jade/10">
                        <Cloud className="h-4 w-4" /> {t("Mở dự án Cloud", "Open Cloud project")}
                      </AppLink>
                    ) : (
                      <button type="button" disabled={creatingProject || saving} onClick={() => void createCloudProject()} className="inline-flex items-center gap-2 rounded-md border border-indigo-300/30 px-3 py-2 text-sm font-medium text-indigo-200 disabled:opacity-50">
                        {creatingProject ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cloud className="h-4 w-4" />}
                        {t("Tạo trên Cloud", "Create on Cloud")}
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={creatingProject || saving || !localWorkspaceSupported || createdProject?.destination === "local"}
                      onClick={() => void createLocalProject()}
                      className="inline-flex items-center gap-2 rounded-md border border-jade/30 px-3 py-2 text-sm font-medium text-jade disabled:opacity-50"
                      aria-label={!localWorkspaceSupported ? t("Trình duyệt này không hỗ trợ Local Workspace.", "This browser does not support Local Workspace.") : undefined}
                    >
                      <HardDrive className="h-4 w-4" />
                      {createdProject?.destination === "local"
                        ? t("Đã tạo Local Workspace", "Local Workspace created")
                        : t("Tạo trong Local Workspace", "Create in Local Workspace")}
                    </button>

                    {scope === "admin" && <button
                      type="button"
                      disabled={creatingProject || saving || Boolean(workflowJob && ["queued", "running"].includes(workflowJob.status))}
                      onClick={() => void developOutline()}
                      className="inline-flex items-center gap-2 rounded-md bg-jade px-3 py-2 text-sm font-semibold text-background disabled:opacity-50"
                    >
                      {workflowJob && ["queued", "running"].includes(workflowJob.status) ? <Loader2 className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}
                      {t("AI tạo Cloud + đề xuất L1", "AI create Cloud + L1 proposal")}
                    </button>}
                  </div>

                  {workflowJob && (
                    <div className="mt-3 rounded-md border border-border bg-background/45 p-3 text-xs leading-5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-foreground">{workflowJob.message}</span>
                        <span className="font-mono text-[11px] uppercase text-jade">{workflowJob.stage}</span>
                      </div>
                      {workflowJob.model && <div className="mt-1 text-muted-foreground">{workflowJob.model}</div>}
                      {workflowJob.latestUsage?.contextPercent != null && <div className="mt-2 text-muted-foreground">Context: {formatUiDecimal(workflowJob.latestUsage.contextPercent, language)}%</div>}
                    </div>
                  )}
                  {workflowNotice && <p className="mt-2 text-xs leading-5 text-muted-foreground">{workflowNotice}</p>}
                  {fallbackPrompt ? <div className="mt-3"><GptFallbackPrompt prompt={fallbackPrompt} onClose={() => setFallbackPrompt("")} /></div> : null}
                  {createdProject?.destination === "local" && (
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      {t("Đã tạo source trong thư mục", "Source created in folder")} <strong className="text-foreground">{createdProject.folderName}</strong>.{" "}
                      <AppLink href={`/workspace-sync?local=${encodeURIComponent(createdProject.workspaceId)}`} className="text-jade underline-offset-4 hover:underline">
                        {t("Mở kết nối Local/Cloud", "Open Local/Cloud connection")}
                      </AppLink>
                    </p>
                  )}
                </div>
              )}

              <label className={labelClass}>{t("Tiêu đề", "Title")}<input value={editing.title} onChange={(event) => patchEditing({ title: event.target.value })} className={inputClass} /></label>
              <div className="grid gap-3 sm:grid-cols-3">
                <label className={labelClass}>{t("Trạng thái", "Status")}<select value={editing.status} onChange={(event) => patchEditing({ status: event.target.value as IdeaStatus })} className={inputClass}>{constants.statuses.filter((v) => v !== "ALL").map((v) => <option key={v} value={v}>{ideaStatusLabel(v, language)}</option>)}</select></label>
                <label className={labelClass}>{t("Loại", "Type")}<select value={editing.type} onChange={(event) => patchEditing({ type: event.target.value as IdeaType })} className={inputClass}>{constants.types.filter((v) => v !== "ALL").map((v) => <option key={v} value={v}>{ideaTypeLabel(v, language)}</option>)}</select></label>
                <label className={labelClass}>{t("Ưu tiên", "Priority")}<select value={editing.priority} onChange={(event) => patchEditing({ priority: event.target.value as IdeaPriority })} className={inputClass}>{constants.priorities.map((v) => <option key={v}>{v}</option>)}</select></label>
              </div>
              <label className={labelClass}>{t("Phạm vi", "Scope")}<input value={editing.scope} onChange={(event) => patchEditing({ scope: event.target.value })} className={inputClass} /></label>
              <label className={labelClass}>{t("Thẻ", "Tags")}<input value={editing.tags} onChange={(event) => patchEditing({ tags: event.target.value })} className={inputClass} /></label>
              <label className={labelClass}>{t("Nguồn", "Origin")}<input value={editing.origin} onChange={(event) => patchEditing({ origin: event.target.value })} className={inputClass} /></label>
              <label className={labelClass}>{t("Tóm tắt", "Summary")}<textarea rows={4} value={editing.summary} onChange={(event) => patchEditing({ summary: event.target.value })} className={inputClass} /></label>
              <label className={labelClass}>{t("Giá trị truyện", "Story value")}<textarea rows={3} value={editing.storyValue} onChange={(event) => patchEditing({ storyValue: event.target.value })} className={inputClass} /></label>
              <label className={labelClass}>{t("Ràng buộc", "Constraints")}<textarea rows={3} value={editing.constraints} onChange={(event) => patchEditing({ constraints: event.target.value })} className={inputClass} /></label>
              <label className={labelClass}>{t("Ghi chú", "Notes")}<textarea rows={4} value={editing.notes} onChange={(event) => patchEditing({ notes: event.target.value })} className={inputClass} /></label>

              <button type="button" disabled={saving || !editing.title.trim()} onClick={() => void save()} className="sticky bottom-0 inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground shadow-lg disabled:opacity-50">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t("Lưu ý tưởng", "Save idea")}
              </button>
            </div>
            </StudioSecondaryDrawer>
          )}
        </div>
    </div>
  );
}
