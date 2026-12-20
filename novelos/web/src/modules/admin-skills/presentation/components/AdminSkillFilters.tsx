import type { AdminSkillFilters as Filters } from "@/modules/admin-skills/domain/admin-skill.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";

const CATEGORIES = ["writing-rule", "writing-craft", "writing-genre", "writing-anti-pattern", "writing-rubric", "style", "governance", "supporting", "ARC_OUTLINE", "CHAPTER_OUTLINE", "CHAPTER_WRITING", "CONTINUITY", "CRITIQUE", "IDEATION", "POV", "REVISION", "SCENE_WRITING", "STYLE", "XIANXIA_AUTHENTICITY"];
const GENRES = ["xianxia", "wuxia", "classical", "historical", "palace-intrigue", "fantasy", "urban", "romance", "mystery", "horror", "military", "apocalypse", "sci-fi", "cyberpunk", "game-system", "school-youth"];

export function AdminSkillFilters({ filters, projects, users = [], showProjectFilter = true, showUserFilter = false, showStatusFilter = true, showCategoryFilter = true, onChange }: { filters: Filters; projects: Array<{ id: string; name: string }>; users?: Array<{ id: string; name: string }>; showProjectFilter?: boolean; showUserFilter?: boolean; showStatusFilter?: boolean; showCategoryFilter?: boolean; onChange: (key: keyof Filters, value: string) => void; }) {
  const { t } = useUiLanguage();
  return <div className="grid gap-2 border-y border-border/70 bg-background/20 py-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
    {showUserFilter ? <Filter value={filters.ownerUserId} onChange={(value) => onChange("ownerUserId", value)} label={t("Mọi tác giả", "All authors")} options={users.map((user) => [user.id, user.name])} /> : null}
    {showProjectFilter ? <Filter value={filters.projectId} onChange={(value) => onChange("projectId", value)} label={t("Mọi dự án", "All projects")} options={projects.map((project) => [project.id, project.name])} /> : null}
    {showCategoryFilter ? <Filter value={filters.category} onChange={(value) => onChange("category", value)} label={t("Mọi nhóm", "All categories")} options={CATEGORIES.map((value) => [value, localizeUiEnum(value, t)])} /> : null}
    <Filter value={filters.language} onChange={(value) => onChange("language", value)} label={t("Mọi ngôn ngữ", "All languages")} options={[["vi", "Tiếng Việt"]]} />
    <Filter value={filters.genre} onChange={(value) => onChange("genre", value)} label={t("Mọi thể loại", "All genres")} options={GENRES.map((value) => [value, localizeUiEnum(value, t)])} />
    <Filter value={filters.runtimeStage} onChange={(value) => onChange("runtimeStage", value)} label={t("Mọi công đoạn", "All stages")} options={["writer", "critic", "reviser"].map((value) => [value, localizeUiEnum(value, t)])} />
    {showStatusFilter ? <Filter value={filters.status} onChange={(value) => onChange("status", value)} label={t("Mọi trạng thái", "All statuses")} options={["ACTIVE", "DRAFT", "DEPRECATED"].map((value) => [value, localizeUiEnum(value, t)])} /> : null}
    <Filter value={filters.promotionStatus} onChange={(value) => onChange("promotionStatus", value)} label={t("Mọi xét duyệt", "All reviews")} options={["NOT_REQUESTED", "CANDIDATE", "REJECTED"].map((value) => [value, localizeUiEnum(value, t)])} />
    <Filter value={filters.createdByType} onChange={(value) => onChange("createdByType", value)} label={t("Mọi nguồn tạo", "All creators")} options={["SYNC", "USER", "GPT", "ADMIN_PROMOTION"].map((value) => [value, localizeUiEnum(value, t)])} />
    <DateFilter value={filters.updatedFrom} onChange={(value) => onChange("updatedFrom", value)} label={t("Cập nhật từ", "Updated from")} /><DateFilter value={filters.updatedTo} onChange={(value) => onChange("updatedTo", value)} label={t("Cập nhật đến", "Updated to")} />
  </div>;
}
function Filter({ value, label, options, onChange }: { value: string; label: string; options: string[][]; onChange: (value: string) => void; }) { return <select aria-label={label} className="min-w-0 rounded-md border border-input bg-background/80 px-2.5 py-2.5 text-xs text-foreground transition-colors hover:border-jade/30" value={value} onChange={(event) => onChange(event.target.value)}><option value="">{label}</option>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>; }
function DateFilter({ value, label, onChange }: { value: string; label: string; onChange: (value: string) => void; }) { return <label className="relative"><span className="sr-only">{label}</span><input type="date" aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} className="w-full rounded-md border border-input bg-background/80 px-2.5 py-2.5 text-xs text-foreground transition-colors hover:border-jade/30" /></label>; }
