import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Archive, RotateCcw, Search, SlidersHorizontal, Sparkles } from "lucide-react";
import { AdminSkillBadge, ProjectScopeBadge, PromotionStatusBadge } from "@/modules/admin-skills/presentation/components/AdminSkillBadge";
import { AdminSkillCatalog } from "@/modules/admin-skills/presentation/components/AdminSkillCatalog";
import { AdminSkillDetail } from "@/modules/admin-skills/presentation/components/AdminSkillDetail";
import { AdminSkillDetailSkeleton } from "@/modules/admin-skills/presentation/components/AdminSkillDetailSkeleton";
import { AdminSkillFilters } from "@/modules/admin-skills/presentation/components/AdminSkillFilters";
import type { useAdminSkills } from "@/modules/admin-skills/presentation/hooks/useAdminSkills";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useMobileDetailState } from "@/shared/presentation/hooks/useMobileDetailState";
import { LoadingView } from "@/shared/presentation/LoadingView";
import { SecondaryInfoButton, SecondaryInfoDrawer } from "@/shared/presentation/SecondaryInfoDrawer";

type SkillState = ReturnType<typeof useAdminSkills>;

export function SkillCatalogView({ skills, title, description, projects, users = [], showProjectFilter = true, showUserFilter = false, showStatusFilter = true, showCategoryFilter = true, canAdminister = false, canArchive = canAdminister, onOpenArchive, openDeepLinkedSkill = false }: { skills: SkillState; title: string; description: string; projects: Array<{ id: string; name: string }>; users?: Array<{ id: string; name: string }>; showProjectFilter?: boolean; showUserFilter?: boolean; showStatusFilter?: boolean; showCategoryFilter?: boolean; canAdminister?: boolean; canArchive?: boolean; onOpenArchive?: () => void; openDeepLinkedSkill?: boolean; }) {
  const { t } = useUiLanguage();
  const [mobileDetailOpen, setMobileDetailOpen] = useMobileDetailState();
  const [query, setQuery] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeFilterCount = Object.values(skills.filters).filter((value) => String(value ?? "").trim() !== "").length;
  const visibleSkills = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return skills.rows;
    return skills.rows.filter((row) =>
      [row.name, row.slug, row.description, row.category]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term)),
    );
  }, [query, skills.rows]);
  useEffect(() => {
    if (openDeepLinkedSkill && skills.selectedId) setMobileDetailOpen(true);
  }, [openDeepLinkedSkill, skills.selectedId, setMobileDetailOpen]);
  const notice = skills.notice === "PROMOTION_PACKAGE_READY" ? t("Đã tải gói đề xuất đưa lên hệ thống.", "Promotion package downloaded.") : skills.notice === "PROJECT_SKILL_ARCHIVED" ? t("Đã lưu trữ kỹ năng của dự án.", "Project skill archived.") : skills.notice === "PROJECT_SKILL_PROMOTED" ? t("Kỹ năng đã được chuyển khỏi dự án và đưa lên toàn hệ thống.", "Skill moved out of project scope and promoted globally.") : skills.notice ? t("Đã cập nhật trạng thái xét duyệt.", "Review status updated.") : "";
  return <>
    <div className={`mb-4 flex-wrap items-start justify-between gap-3 ${mobileDetailOpen ? "hidden xl:flex" : "flex"}`}><div className="flex items-start gap-3"><span className="grid h-10 w-10 place-items-center rounded-lg border border-jade/25 bg-jade/10"><Sparkles className="h-5 w-5 text-jade" /></span><div><h2 className="font-semibold text-foreground">{title}</h2><p className="mt-1 text-xs text-muted-foreground">{description}</p></div></div><div className="flex items-center gap-2">{onOpenArchive ? <button type="button" onClick={onOpenArchive} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs transition-colors hover:bg-secondary"><Archive className="h-4 w-4" />{t("Đã lưu trữ", "Archived")}</button> : null}<button type="button" disabled={skills.busy === "load"} onClick={() => void skills.load()} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs transition-colors hover:bg-secondary disabled:opacity-40"><RotateCcw className={`h-4 w-4 ${skills.busy === "load" ? "animate-spin" : ""}`} />{t("Làm mới", "Refresh")}</button></div></div>
    <InlineNotice show={Boolean(skills.error)} tone="error" visibleClassName="mb-4">{skills.error}</InlineNotice><InlineNotice show={Boolean(notice)} tone="success" visibleClassName="mb-4">{notice}</InlineNotice>
    <div className={mobileDetailOpen ? "hidden xl:block" : "block"}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("Tìm kỹ năng theo tên, mã hoặc mô tả…", "Search skills by name, slug or description…")}
            aria-label={t("Tìm kỹ năng", "Search skills")}
            className="h-11 w-full rounded-md border border-input bg-background/80 pl-9 pr-3 text-sm text-foreground outline-none focus:border-jade/60"
          />
        </label>
        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          aria-haspopup="dialog"
          className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-sm font-medium text-foreground hover:border-jade/40"
        >
          <SlidersHorizontal className="h-4 w-4" />
          {t("Bộ lọc kỹ năng", "Skill filters")}
          {activeFilterCount > 0 ? (
            <span className="rounded-full border border-amber-ink/30 bg-amber-ink/10 px-2 py-0.5 text-[11px] font-semibold text-amber-ink">
              {t(`${activeFilterCount} đang bật`, `${activeFilterCount} on`)}
            </span>
          ) : null}
        </button>
        {query.trim() ? (
          <span className="text-xs text-muted-foreground">
            {visibleSkills.length}/{skills.rows.length} {t("kỹ năng khớp", "skills match")}
          </span>
        ) : null}
      </div>
      <SecondaryInfoDrawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={t("Bộ lọc kỹ năng", "Skill filters")}
        description={t("Lọc theo dự án, nhóm, thể loại, trạng thái và ngày cập nhật. Danh sách cập nhật ngay khi bạn chọn.", "Filter by project, category, genre, status and update date. The list updates as you choose.")}
        wide
      >
      <details className="mb-3 rounded-md border border-border/60 bg-card/70 px-3 py-2 text-xs text-muted-foreground">
        <summary className="cursor-pointer font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          {t("Giải thích phạm vi và trạng thái", "Scope and status legend")}
        </summary>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <ProjectScopeBadge /><span>{t("Kỹ năng riêng của dự án", "Project skill")}</span>
          <PromotionStatusBadge status="CANDIDATE" /><span>{t("Đang xem xét", "Under review")}</span>
          <PromotionStatusBadge status="REJECTED" /><span>{t("Không được duyệt", "Rejected")}</span>
          <PromotionStatusBadge status="NOT_REQUESTED" /><span>{t("Chưa đề nghị đưa lên hệ thống", "Not proposed for the system")}</span>
        </div>
      </details>
      <AdminSkillFilters filters={skills.filters} projects={projects} users={users}
        showProjectFilter={showProjectFilter} showUserFilter={showUserFilter}
        showStatusFilter={showStatusFilter} showCategoryFilter={showCategoryFilter}
        onChange={(key, value) => {
          skills.clearSelection();
          setMobileDetailOpen(false);
          skills.setFilter(key, value);
        }} />
          </SecondaryInfoDrawer>
    </div>
    {skills.busy === "load" && !skills.rows.length ? <LoadingView className="mt-4 min-h-[32rem] rounded-lg border border-border/70 bg-card/70" message={t("Đang tải thư viện kỹ năng…", "Loading skill library…")} /> : <div className="mt-4 grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(24rem,0.72fr)]"><div className={mobileDetailOpen ? "hidden xl:block" : "block"}><AdminSkillCatalog rows={visibleSkills} filterKey={JSON.stringify(skills.filters)} selectedId={skills.selectedId ?? undefined} loadingId={skills.detailLoadingId ?? undefined} onSelect={(id) => { setMobileDetailOpen(true); void skills.select(id); }} /></div><div className={mobileDetailOpen ? "block" : "hidden xl:block"}><button type="button" onClick={() => setMobileDetailOpen(false)} className="mb-3 inline-flex items-center gap-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground xl:hidden"><ArrowLeft className="h-3.5 w-3.5" /> {t("Quay lại danh mục", "Back to catalog")}</button>{skills.detailLoading ? <AdminSkillDetailSkeleton /> : skills.detail ? <AdminSkillDetail detail={skills.detail} busy={skills.busy} note={skills.promotionNote} canAdminister={canAdminister} canArchive={canArchive} onNote={canAdminister ? skills.setPromotionNote : undefined} onReview={canAdminister ? (status) => void skills.review(status) : undefined} onArchive={canArchive ? () => void skills.archive() : undefined} onDownload={canAdminister ? () => void skills.downloadPackage() : undefined} /> : <div className="grid min-h-[32rem] place-items-center rounded-lg border border-dashed border-border/70 bg-card/70 p-8 text-center text-sm text-muted-foreground">{t("Chọn một kỹ năng để xem chi tiết.", "Select a skill to inspect its details.")}</div>}</div></div>}
  </>;
}
