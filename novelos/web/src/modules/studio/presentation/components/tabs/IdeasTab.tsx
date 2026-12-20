import { Plus, RefreshCcw, Save, Trash2 } from "lucide-react";
import type { IdeaCreativeScope, IdeaPriority, IdeaRole, IdeaStatus, IdeaType } from "@/modules/studio/domain/studio.types";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { ideaCreativeScopeLabel, ideaPriorityLabel, ideaStatusLabel, ideaTypeLabel } from "@/modules/studio/presentation/utils/ideaLabels";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import {
  IDEA_PRIORITIES,
  IDEA_CREATIVE_SCOPES,
  IDEA_STATUSES,
  IDEA_TYPES,
  useIdeasTab,
} from "@/modules/studio/presentation/hooks/useIdeasTab";
import { IdeaFilters } from "@/modules/studio/presentation/components/IdeaFilters";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { LoadingView } from "@/shared/presentation/LoadingView";
import { StudioSecondaryDrawer } from "@/modules/studio/presentation/components/StudioSecondaryDrawer";

function badge(status: string) {
  if (status === "ADOPTED") return "text-emerald-200";
  if (status === "CANDIDATE") return "text-amber-200";
  if (status === "PARKED") return "text-indigo-200";
  if (status === "REJECTED") return "text-red-200";
  return "text-slate-300";
}

export function IdeasTab({ studio }: { studio: StudioController }) {
  const projectId = studio.data?.project.id ?? "";
  const { language, t } = useUiLanguage();
  const ideas = useIdeasTab(projectId, studio.data?.cloudSync.remoteProjectId);
  const {
    filtered,
    loading,
    saving,
    error,
    notice,
    editing,
    patchEditing,
    beginCreate,
    beginEdit,
    closeEditor,
    load,
    save,
    remove,
  } = ideas;

  return (
    <section className="grid gap-4">
      <div>
        <EditorialPageHeader
          eyebrow={t("Ý tưởng trong truyện này", "Ideas for this story")}
          title={t("Ý tưởng", "Ideas")}
          description={t("Ý tưởng riêng của truyện này. Ý tưởng chưa được chọn thì chưa vào canon; ý tưởng dùng chung nằm ở Thư viện.", "Ideas for this story only. Unchosen ideas are not canon yet; shared ideas live in the Library.")}
          actions={
            <>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-2 rounded-md border border-border bg-secondary px-3 py-2 text-sm text-foreground hover:bg-accent"
            >
              <RefreshCcw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> {t("Đồng bộ", "Sync")}
            </button>
            <button
              type="button"
              onClick={beginCreate}
              className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" /> {t("Thêm ý tưởng", "Add idea")}
            </button>
            </>
          }
        />
      </div>

      <IdeaFilters ideas={ideas} language={language} t={t} />

      {error && (
        <div className="rounded-md border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-md border border-jade/25 bg-jade/5 px-4 py-3 text-sm text-jade">
          {notice}
        </div>
      )}

      <div>
        <div className="border-t border-border/70">
          {loading ? <LoadingView size={96} className="min-h-64" message={t("Đang tải ý tưởng…", "Loading ideas…")} /> : null}
          {!loading && filtered.map((row) => (
            <article key={row.id} className="group border-b border-border/70 px-3 py-3 transition-colors hover:bg-card/70">
              <div className="flex items-start gap-3">
                <button type="button" onClick={() => beginEdit(row)} className="min-w-0 flex-1 text-left">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-[11px] font-semibold uppercase tracking-[.12em] ${badge(row.status)}`}>
                      {ideaStatusLabel(row.status, language)}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {ideaTypeLabel(row.type, language)}
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {ideaPriorityLabel(row.priority, language)}
                    </span>
                    <span className="rounded border border-indigo-300/20 bg-indigo-300/5 px-1.5 py-0.5 text-[11px] text-indigo-200">
                      {ideaCreativeScopeLabel(row.creativeScope, language)}
                    </span>
                    {row.role === "SOURCE_PATTERN" && (
                      <span className="text-[11px] font-medium uppercase tracking-wider text-indigo-ink">
                        {t("Mẫu tham chiếu", "Source pattern")}
                      </span>
                    )}
                  </div>
                  <h2 className="mt-2 text-base font-semibold text-foreground group-hover:text-jade">{row.title}</h2>
                  {row.summary && <p className="mt-1 line-clamp-2 text-sm leading-6 text-muted-foreground">{row.summary}</p>}
                </button>
                <button
                  type="button"
                  aria-label={t("Lưu trữ ý tưởng", "Archive idea")}
                  onClick={() => void remove(row)}
                  className="min-h-11 min-w-11 rounded-md p-2 text-muted-foreground opacity-0 hover:bg-red-400/10 hover:text-red-300 group-hover:opacity-100 focus:opacity-100"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </article>
          ))}
          {!loading && filtered.length === 0 && (
            <div className="border-b border-border/70 p-8 text-center text-sm text-muted-foreground">
              {t("Chưa có ý tưởng nào phù hợp. Thêm ý tưởng đầu tiên hoặc bỏ bớt bộ lọc.", "No matching ideas yet. Add your first idea or clear some filters.")}
            </div>
          )}
        </div>

        {editing && (
          <StudioSecondaryDrawer
            open
            wide
            title={editing.id ? `${t("Sửa ý tưởng", "Edit idea")} ${editing.id}` : t("Thêm ý tưởng", "Add idea")}
            subtitle={t("Lưu trực tiếp vào `ideas/items/`.", "Saved directly to `ideas/items/`.")}
            onClose={closeEditor}
          >

            <div className="grid gap-3">
              <label className="grid gap-1 text-xs text-muted-foreground">
                {t("Tiêu đề", "Title")}
                <input
                  value={editing.title}
                  onChange={(event) => patchEditing({ title: event.target.value })}
                  className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm text-foreground"
                />
              </label>

              <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
                <label className="grid gap-1 text-xs text-muted-foreground">
                  {t("Trạng thái", "Status")}
                  <select
                    value={editing.status}
                    onChange={(event) => patchEditing({ status: event.target.value as IdeaStatus })}
                    className="rounded-md border border-input px-2 py-2 text-sm"
                  >
                    {IDEA_STATUSES.filter((value) => value !== "ALL").map((value) => <option key={value} value={value}>{ideaStatusLabel(value, language)}</option>)}
                  </select>
                </label>

                <label className="grid gap-1 text-xs text-muted-foreground">
                  {t("Loại", "Type")}
                  <select
                    value={editing.type}
                    onChange={(event) => patchEditing({ type: event.target.value as IdeaType })}
                    className="rounded-md border border-input px-2 py-2 text-sm"
                  >
                    {IDEA_TYPES.filter((value) => value !== "ALL").map((value) => <option key={value} value={value}>{ideaTypeLabel(value, language)}</option>)}
                  </select>
                </label>
                <label className="grid gap-1 text-xs text-muted-foreground">
                  {t("Vai trò", "Role")}
                  <select
                    value={editing.role}
                    onChange={(event) => patchEditing({ role: event.target.value as IdeaRole })}
                    className="rounded-md border border-input px-2 py-2 text-sm"
                  >
                    <option value="PROJECT">{t("Ý tưởng dự án", "Project idea")}</option>
                    <option value="SOURCE_PATTERN">{t("Mẫu tham chiếu", "Source pattern")}</option>
                  </select>
                </label>

                <label className="grid gap-1 text-xs text-muted-foreground">
                  {t("Ưu tiên", "Priority")}
                  <select
                    value={editing.priority}
                    onChange={(event) => patchEditing({ priority: event.target.value as IdeaPriority })}
                    className="rounded-md border border-input px-2 py-2 text-sm"
                  >
                    {IDEA_PRIORITIES.map((value) => <option key={value} value={value}>{ideaPriorityLabel(value, language)}</option>)}
                  </select>
                </label>
              </div>

              <label className="grid gap-1 text-xs text-muted-foreground">
                {t("Phạm vi sử dụng trong flow", "Creative-flow scope")}
                <select
                  value={editing.creativeScope}
                  onChange={(event) => patchEditing({ creativeScope: event.target.value as IdeaCreativeScope })}
                  className="rounded-md border border-input px-3 py-2 text-sm"
                >
                  {IDEA_CREATIVE_SCOPES.filter((value) => value !== "ALL").map((value) => (
                    <option key={value} value={value}>{ideaCreativeScopeLabel(value, language)}</option>
                  ))}
                </select>
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                {t("Phạm vi", "Scope")}
                <input
                  value={editing.scope}
                  onChange={(event) => patchEditing({ scope: event.target.value })}
                  className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                {t("Tóm tắt", "Summary")}
                <textarea
                  rows={4}
                  value={editing.summary}
                  onChange={(event) => patchEditing({ summary: event.target.value })}
                  className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm leading-6 text-foreground"
                />
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                {t("Giá trị truyện", "Story value")}
                <textarea
                  rows={3}
                  value={editing.storyValue}
                  onChange={(event) => patchEditing({ storyValue: event.target.value })}
                  className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm leading-6 text-foreground"
                />
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                {t("Guard / ràng buộc", "Guard / constraints")}
                <textarea
                  rows={3}
                  value={editing.constraints}
                  onChange={(event) => patchEditing({ constraints: event.target.value })}
                  className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm leading-6 text-foreground"
                />
              </label>
              <details className="rounded-md border border-border/70 bg-background/30 p-3" open={editing.role === "SOURCE_PATTERN"}>
                <summary className="cursor-pointer text-xs font-semibold text-foreground">{t("Metadata truy hồi AI/RAG", "AI/RAG retrieval metadata")}</summary>
                <div className="mt-3 grid gap-3">
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className="grid gap-1 text-xs text-muted-foreground">{t("Pattern ID", "Pattern ID")}
                      <input value={editing.patternId} onChange={(event) => patchEditing({ patternId: event.target.value })} className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm text-foreground" />
                    </label>
                    <label className="grid gap-1 text-xs text-muted-foreground">{t("Tác phẩm nguồn", "Source works")}
                      <input value={editing.sourceWorks} onChange={(event) => patchEditing({ sourceWorks: event.target.value })} className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm text-foreground" />
                    </label>
                  </div>
                  <label className="grid gap-1 text-xs text-muted-foreground">{t("Nhóm motif", "Motif families")}
                    <input value={editing.motifFamilies} onChange={(event) => patchEditing({ motifFamilies: event.target.value })} className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm text-foreground" />
                  </label>
                  <label className="grid gap-1 text-xs text-muted-foreground">{t("Chức năng truyện", "Story functions")}
                    <input value={editing.storyFunctions} onChange={(event) => patchEditing({ storyFunctions: event.target.value })} className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm text-foreground" />
                  </label>
                  <label className="grid gap-1 text-xs text-muted-foreground">{t("Trục áp lực", "Pressure axes")}
                    <input value={editing.pressureAxes} onChange={(event) => patchEditing({ pressureAxes: event.target.value })} className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm text-foreground" />
                  </label>
                  <label className="grid gap-1 text-xs text-muted-foreground">{t("Từ khóa truy hồi", "Retrieval keys")}
                    <textarea rows={2} value={editing.retrievalKeys} onChange={(event) => patchEditing({ retrievalKeys: event.target.value })} className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm leading-6 text-foreground" />
                  </label>
                  <label className="grid gap-1 text-xs text-muted-foreground">{t("Nên dùng khi", "Use when")}
                    <textarea rows={2} value={editing.useWhen} onChange={(event) => patchEditing({ useWhen: event.target.value })} className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm leading-6 text-foreground" />
                  </label>
                  <label className="grid gap-1 text-xs text-muted-foreground">{t("Tránh dùng khi", "Avoid when")}
                    <textarea rows={2} value={editing.avoidWhen} onChange={(event) => patchEditing({ avoidWhen: event.target.value })} className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm leading-6 text-foreground" />
                  </label>
                </div>
              </details>

              <label className="grid gap-1 text-xs text-muted-foreground">
                {t("Liên kết owner", "Owner links")}
                <input
                  value={editing.ownerLinks}
                  onChange={(event) => patchEditing({ ownerLinks: event.target.value })}
                  className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                {t("Thẻ", "Tags")}
                <input
                  value={editing.tags}
                  onChange={(event) => patchEditing({ tags: event.target.value })}
                  className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm text-foreground"
                />
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                {t("Ghi chú", "Notes")}
                <textarea
                  rows={3}
                  value={editing.notes}
                  onChange={(event) => patchEditing({ notes: event.target.value })}
                  className="rounded-md border border-input bg-background/70 px-3 py-2 text-sm leading-6 text-foreground"
                />
              </label>

              <button
                type="button"
                disabled={saving || !editing.title.trim()}
                onClick={() => void save()}
                className="sticky bottom-0 inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground shadow-lg disabled:opacity-50"
              >
                <Save className="h-4 w-4" /> {saving ? t("Đang lưu...", "Saving...") : t("Lưu ý tưởng", "Save idea")}
              </button>
            </div>
          </StudioSecondaryDrawer>
        )}
      </div>
    </section>
  );
}
