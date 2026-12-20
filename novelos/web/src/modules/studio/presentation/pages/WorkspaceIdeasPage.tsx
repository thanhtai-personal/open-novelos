import { WorkspaceIdeasPanel } from "@/modules/studio/presentation/components/WorkspaceIdeasPanel";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function WorkspaceIdeasPage({ autoCreate = false }: { autoCreate?: boolean }) {
  const { t } = useUiLanguage();
  return (
    <WorkspaceShell
      active="ideas"
      title={t("Ý tưởng tác giả", "Author ideas")}
      description={t(
        "Ý tưởng riêng của bạn để khởi tạo dự án mới. Ý tưởng dùng bên trong từng dự án được quản lý tại mục Ý tưởng của dự án đó.",
        "Your private ideas for starting new projects. Ideas used inside a project are managed from that project's Ideas section.",
      )}
    >
      <WorkspaceIdeasPanel scope="author" autoCreate={autoCreate} />
    </WorkspaceShell>
  );
}
