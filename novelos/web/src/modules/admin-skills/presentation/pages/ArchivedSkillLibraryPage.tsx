import { SkillCatalogView } from "@/modules/admin-skills/presentation/components/SkillCatalogView";
import { useSkillLibraryPageData } from "@/modules/admin-skills/presentation/hooks/useSkillLibraryPageData";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { InlineNotice } from "@/shared/presentation/InlineNotice";

export function ArchivedSkillLibraryPage() {
  const { t } = useUiLanguage();
  const { admin, canUseSkills, skills, usersError, projects, userOptions } = useSkillLibraryPageData({ archived: true });
  return <WorkspaceShell active={admin ? "admin-skills" : "skills"} title={t("Kỹ năng đã lưu trữ", "Archived skills")} description={t("Kỹ năng dự án đã lưu trữ được tách khỏi thư viện kỹ năng đang hoạt động.", "Archived project skills are separated from the active skill library.")}>
    <div className="mb-5">
      <EditorialPageHeader
        eyebrow={admin ? t("Quản trị · Tài nguyên", "Admin · Resources") : t("Thư viện tác giả", "Author library")}
        title={t("Kỹ năng đã lưu trữ", "Archived skills")}
        description={t("Kỹ năng dự án đã lưu trữ được tách khỏi thư viện kỹ năng đang hoạt động.", "Archived project skills are separated from the active skill library.")}
      />
    </div>
    <InlineNotice show={!canUseSkills} tone="warning" visibleClassName="">{t("Tài khoản cần quyền biên tập viên để sử dụng thư viện kỹ năng.", "Editor access is required to use the skill library.")}</InlineNotice>
    <InlineNotice show={Boolean(usersError)} tone="error" visibleClassName="mb-4">{usersError}</InlineNotice>
    {canUseSkills ? <SkillCatalogView skills={skills} title={t("Kho lưu trữ", "Archive")} description={t(`${skills.rows.length} phiên bản đã lưu trữ`, `${skills.rows.length} archived versions`)} projects={projects} users={userOptions} showProjectFilter showUserFilter={admin} showStatusFilter={false} canAdminister={false} /> : null}
  </WorkspaceShell>;
}
