import { observer } from "mobx-react-lite";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import type { CSSProperties, ReactNode } from "react";
import type { ProjectDashboard } from "@/modules/studio/domain/studio.types";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useStudioShellState } from "@/modules/studio/presentation/hooks/useStudioShellState";
import { AiActivityDrawer } from "@/modules/studio/presentation/components/shell/AiActivityDrawer";
import { StudioMobileDrawer } from "@/modules/studio/presentation/components/shell/StudioMobileDrawer";
import { StudioSidebar } from "@/modules/studio/presentation/components/shell/StudioSidebar";
import { StudioTopBar } from "@/modules/studio/presentation/components/shell/StudioTopBar";
import { UsageDetailModal } from "@/modules/studio/presentation/components/shell/UsageDetailModal";
import { WorkspaceSyncDrawer } from "@/modules/workspace-sync/presentation/components/WorkspaceSyncDrawer";
import { useWorkspaceSourcePreference } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSourcePreference";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import {
  projectRouteToStudioTab,
  type ProjectDestination,
} from "@/modules/studio/domain/studio-navigation-layout.mjs";

export const StudioShell = observer(function StudioShell({ data, notice, projectId, destination, view, children }: { data: ProjectDashboard; notice: string; projectId: string; destination: ProjectDestination; view?: string; children: ReactNode }) {
  const shell = useStudioShellState(destination);
  const account = useWorkspaceAccount();
  const navigate = useNavigate();
  const { t } = useUiLanguage();
  const remoteProjectId = data.cloudSync.remoteProjectId ?? null;
  const sourcePreference = useWorkspaceSourcePreference(
    account.user.id,
    remoteProjectId ?? projectId,
  );
  const railWidth = shell.ui.sidebarCollapsed ? "4.25rem" : "16rem";

  useEffect(() => {
    if (!remoteProjectId || sourcePreference.preference !== "cloud") return;
    void navigate({
      to: "/projects/$projectId",
      params: { projectId: remoteProjectId },
      search: { tab: projectRouteToStudioTab(destination, view), reviewId: undefined },
      replace: true,
    });
  }, [destination, navigate, remoteProjectId, sourcePreference.preference, view]);

  return (
    <main className="quiet-editorial-system xianxia-project-shell xianxia-shell min-h-screen" style={{ "--project-rail": railWidth } as CSSProperties}>
      <StudioTopBar
        data={data}
        activeLabel={shell.activeLabel}
        activeJobsCount={shell.activeJobs.length}
        source="local"
        cloudSourceAvailable={Boolean(remoteProjectId)}
        onSourceChange={sourcePreference.setPreference}
        onOpenMobileNavigation={() => shell.ui.setMobileNavigationOpen(true)}
        onOpenUtility={() => void shell.openUtility()}
        onOpenSync={() => shell.ui.setSyncDrawerOpen(true)}
      />
      <StudioSidebar projectId={projectId} projectName={data.project.name} cloudState={data.cloudSync.state} destination={destination} view={view} collapsed={shell.ui.sidebarCollapsed} onToggle={shell.ui.toggleSidebar} />
      <div className="xianxia-project-stage min-w-0 transition-[padding] duration-300 motion-reduce:transition-none"><div className="xianxia-project-content mx-auto max-w-[1600px] px-3 pb-10 pt-[4.5rem] sm:px-5 lg:px-6 lg:pt-[4.75rem]"><LocalCloudSyncNotice data={data} onOpenSync={() => shell.ui.setSyncDrawerOpen(true)} /><InlineNotice show={Boolean(notice)} tone="success" visibleClassName="mb-4" className="text-sm">{notice}</InlineNotice><section className="min-w-0">{children}</section></div></div>
      <StudioMobileDrawer presence={shell.navPresence} projectId={projectId} projectName={data.project.name} cloudState={data.cloudSync.state} destination={destination} view={view} onClose={() => shell.ui.setMobileNavigationOpen(false)} />
      <AiActivityDrawer presence={shell.utilityPresence} activeJobs={shell.activeJobs} recentUsage={shell.recentUsage} onClose={() => shell.ui.setUtilityDrawerOpen(false)} onSelectUsage={shell.setUsageDetail} />
      <WorkspaceSyncDrawer presence={shell.syncPresence} requestedCloudProjectId={data.cloudSync.remoteProjectId ?? undefined} requestedLocalProjectId={data.project.id} onClose={() => shell.ui.setSyncDrawerOpen(false)} />
      <UsageDetailModal presence={shell.usagePresence} detail={shell.renderedUsageDetail} onClose={() => shell.setUsageDetail(null)} />
    </main>
  );
});

function LocalCloudSyncNotice({ data, onOpenSync }: { data: ProjectDashboard; onOpenSync: () => void }) {
  const { t } = useUiLanguage();
  const sync = data.cloudSync;
  if (sync.state === "UNLINKED" || sync.state === "SYNCED" || !sync.remoteProjectId) return null;
  const message = sync.state === "COMMIT_PENDING" ? t(`Cloud chưa hoàn tất: ${sync.pendingCloudCommitCount} thay đổi đã gửi nhưng chưa commit knowledgeVersion.`, `Cloud is incomplete: ${sync.pendingCloudCommitCount} changes were sent but the knowledgeVersion was not committed.`) : t(`Local có ${sync.unsyncedCount} record chưa lên Cloud: ${sync.newCount} mới, ${sync.modifiedCount} đã sửa, ${sync.deletedCount} đã xóa.`, `Local has ${sync.unsyncedCount} unsynced records: ${sync.newCount} new, ${sync.modifiedCount} modified, ${sync.deletedCount} deleted.`);
  return <InlineNotice show tone="warning" visibleClassName="mb-4" className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{message} {t("Cloud vẫn là dữ liệu chính; bản Local chưa được cập nhật lên Cloud.", "Cloud remains the primary data; the Local copy has not been applied to Cloud.")}</span><button type="button" onClick={onOpenSync} className="shrink-0 font-medium underline underline-offset-4">{t("Mở đồng bộ Local → Cloud", "Open Local → Cloud Sync")}</button></InlineNotice>;
}
