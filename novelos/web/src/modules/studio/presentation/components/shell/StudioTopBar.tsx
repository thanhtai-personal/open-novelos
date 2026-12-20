import type { ProjectDashboard } from "@/modules/studio/domain/studio.types";
import type { WorkspaceSourcePreference } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSourcePreference";
import { WorkspaceSourceSelector } from "@/modules/workspace-sync/presentation/components/WorkspaceSourceSelector";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { LanguageSwitcher } from "@/shared/i18n/LanguageSwitcher";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { StitchIcon } from "@/shared/presentation/StitchIcon";
import { ThemeToggle } from "@/shared/presentation/ThemeToggle";
import { BuyMeACoffeeButton } from "@/shared/presentation/BuyMeACoffeeButton";

export function StudioTopBar({
  data,
  activeLabel,
  activeJobsCount,
  source,
  cloudSourceAvailable,
  onSourceChange,
  onOpenMobileNavigation,
  onOpenUtility,
  onOpenSync,
}: {
  data: ProjectDashboard;
  activeLabel: string;
  activeJobsCount: number;
  source: WorkspaceSourcePreference;
  cloudSourceAvailable: boolean;
  onSourceChange: (source: WorkspaceSourcePreference) => void;
  onOpenMobileNavigation: () => void;
  onOpenUtility: () => void;
  onOpenSync: () => void;
}) {
  const { t } = useUiLanguage();
  const account = useWorkspaceAccount();
  const cloudSettled = data.cloudSync.state === "SYNCED" || data.cloudSync.state === "UNLINKED";
  const syncLabel = data.cloudSync.state === "UNLINKED" ? t("Chưa kết nối Cloud", "Cloud not connected") : data.cloudSync.state === "SYNCED" ? t("Đã đồng bộ", "Synced") : `${data.cloudSync.unsyncedCount} ${t("chờ đồng bộ", "pending")}`;

  return (
    <header className="xianxia-project-header immortal-project-topbar !fixed !inset-x-0 !top-0 !z-[45] min-h-14 max-w-[100vw] border-b px-2 sm:h-14 sm:px-4 lg:!left-[var(--project-rail)] lg:!right-0 lg:max-w-none lg:px-6">
      <div className="flex min-h-14 min-w-0 items-center gap-1.5 py-1 sm:h-full sm:gap-3 sm:py-0">
        <button type="button" aria-label={t("Mở điều hướng", "Open navigation")} onClick={onOpenMobileNavigation} className="grid h-11 w-11 shrink-0 place-items-center text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden">
          <StitchIcon name="menu" className="text-[22px]" />
        </button>
        <div className="min-w-0 flex-1 basis-0">
          <div title={data.project.name} className="line-clamp-2 break-words text-[13px] font-medium leading-tight text-foreground sm:text-sm">{data.project.name}</div>
          <div title={activeLabel} className="mt-0.5 break-words text-[11px] leading-tight text-muted-foreground">{activeLabel}</div>
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Mobile: donate icon-only so the story title keeps its width; label returns at sm+. */}
          <span className="shrink-0 sm:hidden"><BuyMeACoffeeButton compact iconOnly className="!min-h-11 !min-w-11 !px-2" /></span>
          <span className="hidden shrink-0 sm:block"><BuyMeACoffeeButton compact className="!min-h-11 !px-2.5" /></span>
          <WorkspaceSourceSelector
            source={source}
            localAvailable
            cloudAvailable={cloudSourceAvailable}
            onChange={onSourceChange}
          />
          <button type="button" onClick={onOpenSync} className={`inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-md border px-2 text-xs ${cloudSettled ? "border-border bg-card text-jade" : "border-primary/30 bg-primary/[.07] text-primary"}`} aria-label={t("Mở đồng bộ Local / Cloud", "Open Local / Cloud sync")} title={syncLabel}>
            <StitchIcon name="cloud_sync" className="text-[18px]" />
            <span className="hidden sm:inline">{syncLabel}</span>
          </button>
          <div className="hidden shrink-0 md:block"><ThemeToggle compact /></div>
          <div className="hidden shrink-0 md:block"><LanguageSwitcher compact /></div>
          <button type="button" aria-label={t("Mở tác vụ AI", "Open AI jobs")} onClick={onOpenUtility} className="relative hidden h-9 w-9 place-items-center rounded border border-border text-muted-foreground hover:text-jade focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary md:grid">
            <StitchIcon name="monitor_heart" className="text-[20px]" />
            {activeJobsCount > 0 ? <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-jade px-1 text-[8px] font-bold text-jade-foreground">{activeJobsCount}</span> : null}
          </button>
          <AppLink href="/settings/account" aria-label={t("Tài khoản", "Account")} className="hidden h-9 w-9 place-items-center md:grid rounded-full border border-border bg-card text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <StitchIcon name="account_circle" className="text-[20px]" />
          </AppLink>
          {account.hasSession ? (
            <button type="button" onClick={() => void account.signOut()} disabled={account.signingOut} aria-label={t("Đăng xuất", "Sign out")} className="hidden h-9 w-9 place-items-center rounded border border-destructive/25 text-destructive hover:bg-destructive/10 disabled:opacity-40 2xl:grid">
              <StitchIcon name={account.signingOut ? "progress_activity" : "logout"} className={`text-[20px] ${account.signingOut ? "animate-spin motion-reduce:animate-none" : ""}`} />
            </button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
