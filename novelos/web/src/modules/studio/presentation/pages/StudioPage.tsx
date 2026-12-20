import { Cloud, HardDrive } from "lucide-react";
import { observer } from "mobx-react-lite";
import { ProjectSkillsPanel } from "@/modules/admin-skills/presentation/components/ProjectSkillsPanel";
import { AiJobsProvider } from "@/modules/studio/presentation/context/AiJobsContext";
import { StudioUiStoreProvider } from "@/modules/studio/presentation/context/StudioUiStoreContext";
import { StudioShell } from "@/modules/studio/presentation/components/StudioShell";
import { StudioTabContent } from "@/modules/studio/presentation/components/StudioTabContent";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { useStudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";
import type { ProjectDestination } from "@/modules/studio/domain/studio-navigation-layout.mjs";
import { ProjectOverviewTab } from "@/modules/studio/presentation/components/tabs/ProjectOverviewTab";
import { WorkspaceSyncPage } from "@/modules/workspace-sync/presentation/pages/WorkspaceSyncPage";
import { AppLink } from "@/shared/presentation/AppLink";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { LoadingScreen } from "@/shared/presentation/LoadingScreen";

const LOCAL_RUNTIME_ERROR = "LOCAL_MODE_REQUIRED";

export function StudioPage({ projectId, destination, view, tab }: { projectId: string; destination: ProjectDestination; view?: string; tab: StudioTab }) {
  return <StudioUiStoreProvider projectId={projectId}><StudioPageContent projectId={projectId} destination={destination} view={view} tab={tab} /></StudioUiStoreProvider>;
}

const StudioPageContent = observer(function StudioPageContent({ projectId, destination, view, tab }: { projectId: string; destination: ProjectDestination; view?: string; tab: StudioTab }) {
  const studio = useStudioController(projectId, tab);
  if (!studio.data && !studio.error) return <LoadingScreen />;
  if (!studio.data && studio.error.includes(LOCAL_RUNTIME_ERROR)) return <LocalWorkspaceUnavailable />;
  if (!studio.data) return <main className="mx-auto max-w-3xl p-8"><div className="rounded-lg border border-red-400/30 bg-red-400/10 p-5 text-red-200">{studio.error}</div></main>;
  return (
    <AiJobsProvider projectId={studio.data.project.id}>
      <StudioShell data={studio.data} notice={studio.notice} projectId={projectId} destination={destination} view={view}>
        {destination === "overview" ? <ProjectOverviewTab studio={studio} /> : destination === "source-sync" ? <WorkspaceSyncPage requestedCloudProjectId={studio.data.cloudSync.remoteProjectId ?? undefined} requestedLocalProjectId={studio.data.project.id} embedded /> : destination === "skills" ? <ProjectSkillsPanel cloudProjectId={studio.data.cloudSync.remoteProjectId} /> : <StudioTabContent studio={studio} />}
      </StudioShell>
    </AiJobsProvider>
  );
});

function LocalWorkspaceUnavailable() {
  const { t } = useUiLanguage();
  return (
    <WorkspaceShell active="projects" title={t("Không gian cục bộ", "Local workspace")} description={t("Dự án cục bộ cần quyền truy cập hệ thống tệp trên máy của bạn. NovelOS Cloud và các dự án trên đám mây vẫn hoạt động bình thường.", "Local projects need access to your computer's filesystem. NovelOS Cloud and Cloud projects remain available.")}>
      <div className="mx-auto grid max-w-3xl gap-5 py-10"><section className="xianxia-panel p-6 sm:p-8"><div className="editorial-section-label">{t("RANH GIỚI KHÔNG GIAN LÀM VIỆC", "WORKSPACE BOUNDARY")}</div><h1 className="xianxia-literary mt-3 text-3xl text-foreground">{t("Dự án này thuộc không gian cục bộ.", "This project belongs to your Local workspace.")}</h1><p className="mt-4 max-w-2xl text-sm leading-7 text-muted-foreground">{t("Bản triển khai đám mây không thể đọc hệ thống tệp trên máy cá nhân. Đây không phải lỗi AI và không khóa NovelOS: bạn vẫn có thể mở dự án đám mây, quản lý đồng bộ hoặc chạy chế độ cục bộ để tiếp tục dự án này.", "The Cloud deployment cannot read your computer's filesystem. This is not an AI failure and does not lock NovelOS: you can still open Cloud projects, manage sync, or run Local Mode to continue this project.")}</p><div className="mt-6 grid gap-3 sm:grid-cols-2"><AppLink href="/projects" className="xianxia-toolbar-control flex min-h-20 items-center gap-3 p-4"><Cloud className="h-5 w-5 text-indigo-300" /><span><strong className="block text-sm text-foreground">{t("Mở danh sách dự án", "Open project list")}</strong><small className="mt-1 block text-xs text-muted-foreground">{t("Không gian đám mây vẫn khả dụng.", "Cloud workspace is still available.")}</small></span></AppLink><AppLink href="/workspace-sync" className="xianxia-toolbar-control flex min-h-20 items-center gap-3 p-4"><HardDrive className="h-5 w-5 text-jade" /><span><strong className="block text-sm text-foreground">{t("Cục bộ & Đồng bộ", "Local & Sync")}</strong><small className="mt-1 block text-xs text-muted-foreground">{t("Liên kết hoặc kiểm tra trạng thái đồng bộ.", "Connect or check sync status.")}</small></span></AppLink></div></section></div>
    </WorkspaceShell>
  );
}
