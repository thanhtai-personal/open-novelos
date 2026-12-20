import { Cloud, CloudCog, HardDrive, Loader2, LogOut, Menu } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";
import type { CloudWorkspaceSummary } from "@/modules/workspace-sync/domain/workspace-sync.types";
import type { WorkspaceSourcePreference } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSourcePreference";
import { WorkspaceSourceSelector } from "@/modules/workspace-sync/presentation/components/WorkspaceSourceSelector";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { useCloudStudioShellState } from "@/modules/cloud-workspace/presentation/hooks/useCloudStudioShellState";
import { StudioMobileDrawer } from "@/modules/studio/presentation/components/shell/StudioMobileDrawer";
import { StudioSidebar } from "@/modules/studio/presentation/components/shell/StudioSidebar";
import { projectDestinationForStudioTab, projectRouteToStudioTab } from "@/modules/studio/domain/studio-navigation-layout.mjs";
import { WorkspaceSyncDrawer } from "@/modules/workspace-sync/presentation/components/WorkspaceSyncDrawer";
import { LanguageSwitcher } from "@/shared/i18n/LanguageSwitcher";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { ThemeToggle } from "@/shared/presentation/ThemeToggle";
import { BuyMeACoffeeButton } from "@/shared/presentation/BuyMeACoffeeButton";
import { CloudDrawerProvider } from "@/modules/cloud-workspace/presentation/components/CloudDrawerHost";

export function CloudStudioShell({
  project,
  tab,
  activeLabel,
  localWorkspaceId,
  localProjectId,
  dataSource,
  sourceAvailability,
  onSourceChange,
  onSelectTab,
  children,
}: {
  project: CloudWorkspaceSummary;
  tab: StudioTab;
  activeLabel: string;
  localWorkspaceId?: string;
  localProjectId?: string;
  dataSource: WorkspaceSourcePreference;
  sourceAvailability: { local: boolean; cloud: boolean };
  onSourceChange: (source: WorkspaceSourcePreference) => void;
  onSelectTab: (tab: StudioTab) => void;
  children: ReactNode;
}) {
  const { t } = useUiLanguage();
  const account = useWorkspaceAccount();
  const shell = useCloudStudioShellState(onSelectTab);
  const [destination, activeView] = projectDestinationForStudioTab(tab);
  const railWidth = shell.collapsed ? "4.25rem" : "16rem";
  const selectRoute = (nextDestination: typeof destination, nextView?: string) =>
    shell.selectTab(projectRouteToStudioTab(nextDestination, nextView));

  return (
    <CloudDrawerProvider>
    <main
      className="quiet-editorial-system xianxia-project-shell xianxia-shell min-h-screen"
      style={{ "--project-rail": railWidth } as CSSProperties}
    >
      <StudioSidebar
        projectId={project.id}
        projectName={project.name}
        cloudState="SYNCED"
        destination={destination}
        view={activeView}
        collapsed={shell.collapsed}
        onToggle={shell.toggleCollapsed}
        onSelectRoute={selectRoute}
      />

      <header className="xianxia-project-header immortal-project-topbar !fixed !inset-x-0 !top-0 !z-[45] min-h-14 max-w-[100vw] border-b px-2 sm:h-14 sm:px-4 lg:!left-[var(--project-rail)] lg:!right-0 lg:max-w-none lg:px-6">
        <div className="flex min-h-14 min-w-0 items-center gap-1.5 py-1 sm:h-full sm:gap-3 sm:py-0">
          <button
            type="button"
            aria-label={t("Mở điều hướng", "Open navigation")}
            onClick={shell.openMobile}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0 flex-1 basis-0">
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <h1 title={project.name} className="line-clamp-2 min-w-0 break-words text-[13px] font-semibold leading-tight text-foreground sm:text-sm">{project.name}</h1>
              <span aria-hidden="true" className="hidden shrink-0 text-muted-foreground/60 sm:inline">/</span>
              <span title={activeLabel} className="hidden min-w-0 break-words leading-tight text-muted-foreground sm:line-clamp-2">{activeLabel}</span>
              <span className="hidden shrink-0 items-center gap-1 rounded-full border border-indigo-ink/30 bg-indigo-ink/10 px-2 py-0.5 text-[11px] font-medium text-indigo-ink md:inline-flex">
                {dataSource === "local" ? <HardDrive className="h-3 w-3" /> : <Cloud className="h-3 w-3" />}
                {dataSource === "local" ? t("Trên máy", "On this device") : t("Đám mây", "Cloud")}
              </span>
            </div>
            <div title={activeLabel} className="mt-0.5 break-words text-[11px] leading-tight text-muted-foreground sm:hidden">{activeLabel}</div>
          </div>

          {/* Mobile: donate icon-only so the story title keeps its width; label returns at sm+. */}
          <span className="shrink-0 sm:hidden"><BuyMeACoffeeButton compact iconOnly className="!min-h-11 !min-w-11 !px-2" /></span>
          <span className="hidden shrink-0 sm:block"><BuyMeACoffeeButton compact className="!min-h-11 !px-2.5" /></span>
          <WorkspaceSourceSelector
            source={dataSource}
            localAvailable={sourceAvailability.local}
            cloudAvailable={sourceAvailability.cloud}
            onChange={onSourceChange}
          />
          <button
            type="button"
            onClick={shell.openSync}
            aria-label={t("Mở đồng bộ Local / Cloud", "Open Local / Cloud sync")}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-2 text-xs font-medium text-primary transition-colors hover:bg-primary/16"
          >
            <CloudCog className="h-4 w-4" />
            <span className="hidden lg:inline">{t("Đồng bộ", "Sync")}</span>
          </button>
          <div className="hidden shrink-0 md:block"><ThemeToggle compact /></div>
          <div className="hidden shrink-0 md:block"><LanguageSwitcher compact /></div>
          {account.hasSession ? (
            <button
              type="button"
              onClick={() => void account.signOut()}
              disabled={account.signingOut}
              aria-label={t("Đăng xuất", "Sign out")}
              className="hidden h-9 w-9 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive disabled:opacity-50 xl:grid"
            >
              {account.signingOut ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : <LogOut className="h-4 w-4" />}
            </button>
          ) : null}
        </div>
      </header>

      <div className="xianxia-project-stage min-w-0 transition-[padding] duration-300 motion-reduce:transition-none">
        <div className="mx-auto max-w-[1680px] px-3 pb-10 pt-[4.5rem] sm:px-5 lg:px-8 lg:pt-[4.75rem]">
          {children}
        </div>
      </div>

      <StudioMobileDrawer
        presence={shell.mobilePresence}
        projectId={project.id}
        projectName={project.name}
        cloudState="SYNCED"
        destination={destination}
        view={activeView}
        onSelectRoute={selectRoute}
        onClose={shell.closeMobile}
      />
      <WorkspaceSyncDrawer
        presence={shell.syncPresence}
        requestedCloudProjectId={project.id}
        requestedLocalWorkspaceId={localWorkspaceId}
        requestedLocalProjectId={localProjectId}
        onClose={shell.closeSync}
      />
    </main>
    </CloudDrawerProvider>
  );
}
