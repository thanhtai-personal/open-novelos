import { BrainCircuit, Repeat2, Sparkles, WandSparkles } from "lucide-react";
import { AdminCreativeResourceCatalog } from "@/modules/admin-skills/presentation/components/AdminCreativeResourceCatalog";
import { ArchivedSkillsDrawer } from "@/modules/admin-skills/presentation/components/ArchivedSkillsDrawer";
import { SkillCatalogView } from "@/modules/admin-skills/presentation/components/SkillCatalogView";
import { useSkillLibraryPageData } from "@/modules/admin-skills/presentation/hooks/useSkillLibraryPageData";
import { useAdminSkills } from "@/modules/admin-skills/presentation/hooks/useAdminSkills";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { AppLink } from "@/shared/presentation/AppLink";
import { useClearArchivedSkillSelection, useSkillLibraryPageState } from "@/modules/admin-skills/presentation/hooks/useSkillLibraryPageState";

export function SkillLibraryPage({ initialSkillId }: { initialSkillId?: string } = {}) {
  const { t } = useUiLanguage();
  const { admin, canUseSkills, skills, usersError, projects, userOptions } = useSkillLibraryPageData();
  const state = useSkillLibraryPageState({ admin, initialSkillId, selectSkill: skills.select });
  const { tab, setTab, archiveOpen } = state;
  const styles = useAdminSkills(canUseSkills && !admin && tab === "styles", { mode: "library", category: "STYLE" });
  const archivedSkills = useAdminSkills(canUseSkills && archiveOpen, { mode: admin ? "admin" : "library", status: "ARCHIVED" });
  useClearArchivedSkillSelection(archiveOpen, archivedSkills.clearSelection);

  const tabs = [
    { id: "skills" as const, label: t("Kỹ năng", "Skills"), Icon: Sparkles },
    { id: "styles" as const, label: t("Phong cách", "Styles"), Icon: WandSparkles },
    ...(admin ? [{ id: "motifs" as const, label: t("Mô-típ", "Motifs"), Icon: Repeat2 }] : []),
  ];

  return <WorkspaceShell active={admin ? "admin-skills" : "skills"} title={admin ? t("Tài nguyên sáng tác", "Creative resources") : t("Thư viện kỹ năng", "Skill library")} description={admin ? t("Quản lý kỹ năng, phong cách và mô-típ dùng chung. Ý tưởng là dữ liệu riêng của từng tác giả và từng dự án.", "Manage shared skills, styles and motifs. Ideas remain private to each author and project.") : t("Toàn bộ kỹ năng thuộc các dự án của bạn.", "All skills across your projects.")}>
    <header className="editorial-page-header mb-3">
      <div className="min-w-0">
        <p className="editorial-kicker">{admin ? t("Quản trị · Tài nguyên", "Admin · Resources") : t("Thư viện tác giả", "Author library")}</p>
        <h1 className="editorial-page-title">{admin ? t("Kỹ năng & tài nguyên dùng chung", "Skills & shared resources") : t("Thư viện kỹ năng", "Skill library")}</h1>
        <p className="editorial-page-copy">{admin ? t("Quản lý kỹ năng, phong cách và motif. Ý tưởng riêng vẫn thuộc từng tác giả.", "Manage skills, styles and motifs. Private ideas remain with their authors.") : t("Duyệt kỹ năng thuộc các dự án bạn có quyền truy cập.", "Browse skills from your accessible projects.")}</p>
      </div>
    {admin ? <div className="editorial-page-actions"><AppLink href="/admin/skills/experiences" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-indigo-ink/35 bg-indigo-ink/12 px-4 py-2 text-sm font-medium text-indigo-ink transition-colors hover:bg-indigo-ink/18 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-ink"><BrainCircuit className="h-4 w-4" />{t("Kinh nghiệm sửa truyện", "Correction learning")}</AppLink></div> : null}
    </header>
    <InlineNotice show={!canUseSkills} tone="warning" visibleClassName="">{t("Tài khoản cần quyền biên tập viên để sử dụng thư viện kỹ năng.", "Editor access is required to use the skill library.")}</InlineNotice>
    <InlineNotice show={Boolean(usersError)} tone="error" visibleClassName="mb-4">{usersError}</InlineNotice>
    {canUseSkills ? <>
      <div className="mb-3 inline-flex flex-wrap gap-1 rounded-xl border border-border bg-secondary/60 p-1" role="tablist" aria-label={t("Loại tài nguyên", "Resource type")}>{tabs.map(({ id, label, Icon }) => <button key={id} type="button" role="tab"
        id={"resource-tab-" + id} aria-controls={"resource-panel-" + id}
        aria-selected={tab === id} tabIndex={tab === id ? 0 : -1}
        onClick={() => setTab(id)}
        onKeyDown={(event) => {
          if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const index = tabs.findIndex((item) => item.id === id);
          const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1
            : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
          setTab(tabs[nextIndex].id);
          const buttons = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
          buttons?.[nextIndex]?.focus();
        }}
        className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${tab === id ? "bg-card font-semibold text-foreground shadow-sm ring-1 ring-primary/35 [&>svg]:text-primary" : "text-muted-foreground hover:bg-card/60 hover:text-foreground"}`}><Icon className="h-4 w-4" />{label}</button>)}</div>
      {tab === "skills" ? <div id="resource-panel-skills" role="tabpanel" aria-labelledby="resource-tab-skills"><SkillCatalogView skills={skills} title={t("Thư viện kỹ năng", "Skill library")} description={skills.busy === "load" && !skills.rows.length ? t("Đang tải kỹ năng…", "Loading skills…") : t(`${skills.rows.length} phiên bản trong phạm vi hiện tại`, `${skills.rows.length} versions in the current scope`)} projects={projects} users={userOptions} showProjectFilter showUserFilter={admin} canAdminister={admin} onOpenArchive={state.openArchive} openDeepLinkedSkill={Boolean(initialSkillId)} /><ArchivedSkillsDrawer open={archiveOpen} onClose={state.closeArchive} skills={archivedSkills} /></div> : null}
      {tab === "styles" ? <div id="resource-panel-styles" role="tabpanel" aria-labelledby="resource-tab-styles">{admin
        ? <AdminCreativeResourceCatalog type="STYLE" />
        : <SkillCatalogView skills={styles} title={t("Phong cách viết", "Writing styles")} description={styles.busy === "load" && !styles.rows.length ? t("Đang tải kỹ năng phong cách…", "Loading style skills…") : t(`${styles.rows.length} kỹ năng phong cách`, `${styles.rows.length} style skills`)} projects={projects} users={userOptions} showProjectFilter showUserFilter={false} showCategoryFilter={false} canAdminister={false} />}</div> : null}
      {tab === "motifs" && admin ? <div id="resource-panel-motifs" role="tabpanel" aria-labelledby="resource-tab-motifs"><AdminCreativeResourceCatalog type="MOTIF" /></div> : null}
    </> : null}
  </WorkspaceShell>;
}
