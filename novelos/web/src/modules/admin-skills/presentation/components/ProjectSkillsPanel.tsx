import { SkillCatalogView } from "@/modules/admin-skills/presentation/components/SkillCatalogView";
import { useAdminSkills } from "@/modules/admin-skills/presentation/hooks/useAdminSkills";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { InlineNotice } from "@/shared/presentation/InlineNotice";

export function ProjectSkillsPanel({ cloudProjectId }: { cloudProjectId?: string | null }) {
  const { t } = useUiLanguage();
  const enabled = Boolean(cloudProjectId);
  const skills = useAdminSkills(enabled, { mode: "library", projectId: cloudProjectId ?? "" });

  if (!cloudProjectId) {
    return <InlineNotice show tone="warning" visibleClassName="">{t("Dự án cần liên kết với đám mây trước khi có thể đọc kỹ năng riêng.", "Connect this project to Cloud before reading its project-specific skills.")}</InlineNotice>;
  }

  return (
    <SkillCatalogView
      skills={skills}
      title={t("Kỹ năng của dự án", "Project skills")}
      description={t(`${skills.rows.length} phiên bản chỉ thuộc dự án này`, `${skills.rows.length} versions scoped only to this project`)}
      projects={[]}
      showProjectFilter={false}
      showUserFilter={false}
      canAdminister={false}
      canArchive
    />
  );
}
