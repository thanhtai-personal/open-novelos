import { CloudStudioContent } from "@/modules/cloud-workspace/presentation/components/CloudStudioContent";
import { CloudStudioShell } from "@/modules/cloud-workspace/presentation/components/CloudStudioShell";
import { useCloudWorkspaceController } from "@/modules/cloud-workspace/presentation/hooks/useCloudWorkspaceController";
import { STUDIO_NAVIGATION } from "@/modules/studio/domain/studio.constants";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import type { WorkspaceSourcePreference } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSourcePreference";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { LoadingScreen } from "@/shared/presentation/LoadingScreen";
import { useCloudWorkspacePageState } from "@/modules/cloud-workspace/presentation/hooks/useCloudWorkspacePageState";
import type { ResourceExplorerSearch } from "@/modules/cloud-workspace/domain/resource-explorer-config";
export { normalizeCloudStudioTab } from "@/modules/cloud-workspace/domain/cloud-studio-tab";

export function CloudWorkspacePage({
  projectId,
  tab: controlledTab,
  reviewId,
  onTabChange,
  onOpenReview,
  explorerSearch,
  onExplorerSearchChange,
}: {
  projectId: string;
  tab?: StudioTab;
  reviewId?: string;
  onTabChange?: (tab: StudioTab, selectedResourceId?: string) => void;
  onOpenReview?: (reviewId: string) => void;
  explorerSearch?: ResourceExplorerSearch;
  onExplorerSearchChange?: (patch: Partial<ResourceExplorerSearch>, replace?: boolean) => void;
}) {
  const { t } = useUiLanguage();
  const pageState = useCloudWorkspacePageState(controlledTab);
  const { tab, newRecordDraftDirty, setInternalTab, setNewRecordDraftDirty } = pageState;
  const cloud = useCloudWorkspaceController(projectId, tab, explorerSearch, onExplorerSearchChange);
  const navigation = STUDIO_NAVIGATION.find((item) => item.key === tab);
  const activeLabel = navigation ? t(navigation.label, navigation.labelEn) : undefined;

  if (!cloud.sessionReady) {
    return <LoadingScreen />;
  }

  if (!cloud.session) {
    return (
      <WorkspaceShell
        active="projects"
        title={t("Không gian làm việc đám mây", "Cloud Workspace")}
        description={t("Dự án này được lưu trên NovelOS Cloud.", "This project is stored on NovelOS Cloud.")}
      >
        <InlineNotice show tone="warning" visibleClassName="">
          {t("Hãy đăng nhập NovelOS Cloud từ màn hình Đồng bộ để mở dự án này.", "Sign in to NovelOS Cloud from the Sync screen to open this project.")}
        </InlineNotice>
      </WorkspaceShell>
    );
  }

  if (!cloud.project) {
    if (cloud.projectLoading) return <LoadingScreen />;
    return (
      <main className="grid min-h-screen place-items-center p-6">
        <InlineNotice show tone="error" visibleClassName="max-w-2xl">
          {cloud.error || t("Không tải được dự án trên đám mây.", "Unable to load the Cloud project.")}
        </InlineNotice>
      </main>
    );
  }

  const selectTab = (next: StudioTab, selectedResourceId?: string) => {
    if (cloud.saving) {
      window.alert(t("Đang lưu thay đổi; đợi hoàn tất trước khi chuyển màn hình.", "Changes are saving; wait for the save to finish before navigating."));
      return;
    }
    if ((cloud.dirty || newRecordDraftDirty) && !window.confirm(t("Bỏ thay đổi chưa lưu?", "Discard unsaved changes?"))) return;
    if (onTabChange) onTabChange(next, selectedResourceId);
    else setInternalTab(next);
  };

  const selectSource = (next: WorkspaceSourcePreference) => {
    if (next === cloud.dataSource) return;
    if (cloud.saving) {
      window.alert(t("Đang lưu thay đổi; đợi hoàn tất trước khi đổi nguồn dữ liệu.", "Changes are saving; wait for the save to finish before switching data sources."));
      return;
    }
    if ((cloud.dirty || newRecordDraftDirty) && !window.confirm(t("Bỏ thay đổi chưa lưu và đổi nguồn dữ liệu?", "Discard unsaved changes and switch data source?"))) return;
    cloud.setSourcePreference(next);
  };

  return (
    <CloudStudioShell
      project={cloud.project}
      tab={tab}
      activeLabel={activeLabel ?? "NovelOS"}
      localWorkspaceId={cloud.localProject?.workspaceId}
      localProjectId={cloud.localProject?.projectId}
      dataSource={cloud.dataSource}
      sourceAvailability={cloud.sourceAvailability}
      onSourceChange={selectSource}
      onSelectTab={selectTab}
    >
      <InlineNotice show={Boolean(cloud.error)} tone="error" visibleClassName="mb-4">{cloud.error}</InlineNotice>
      <InlineNotice show={Boolean(cloud.saveError)} tone="error" visibleClassName="mb-4">{cloud.saveError}</InlineNotice>
      <InlineNotice show={Boolean(cloud.notice)} tone="success" visibleClassName="mb-4">{cloud.notice}</InlineNotice>
      <CloudStudioContent tab={tab} cloud={cloud} reviewId={reviewId} onSelectTab={selectTab} onOpenReview={onOpenReview} onUnsavedChange={setNewRecordDraftDirty} />
    </CloudStudioShell>
  );
}
