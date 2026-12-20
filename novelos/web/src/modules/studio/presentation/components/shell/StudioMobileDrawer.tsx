import type { ProjectDestination } from "@/modules/studio/domain/studio-navigation-layout.mjs";
import { StudioNavigation } from "@/modules/studio/presentation/components/shell/StudioNavigation";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { StitchIcon } from "@/shared/presentation/StitchIcon";
import { ThemeToggle } from "@/shared/presentation/ThemeToggle";
import { LanguageSwitcher } from "@/shared/i18n/LanguageSwitcher";
import { AppLink } from "@/shared/presentation/AppLink";
import { useNavigationDialogFocus } from "@/shared/presentation/hooks/useNavigationDialogFocus";

export function StudioMobileDrawer({ presence, projectId, projectName, cloudState, destination, view, onClose, onSelectRoute }: {
  presence: { mounted: boolean; visible: boolean }; projectId: string; projectName: string; cloudState: string; destination: ProjectDestination; view?: string; onClose: () => void; onSelectRoute?: (destination: ProjectDestination, view?: string) => void;
}) {
  const { t } = useUiLanguage();
  const dialogRef = useNavigationDialogFocus(presence.visible);
  if (!presence.mounted) return null;

  return (
    <div className="!fixed inset-0 !z-[90] h-[100dvh] w-screen max-w-[100vw] overflow-hidden lg:hidden" aria-hidden={!presence.visible} inert={!presence.visible}>
      <button type="button" aria-label={t("Đóng menu", "Close menu")} onClick={onClose} data-visible={presence.visible} className="novelos-overlay-backdrop absolute inset-0 bg-black/70" />
      <aside ref={dialogRef} data-visible={presence.visible} role="dialog" aria-modal="true" aria-label={t("Điều hướng dự án", "Project navigation")} className="novelos-drawer-left xianxia-sidebar absolute inset-y-0 left-0 flex h-full max-h-[100dvh] w-[min(88vw,20rem)] max-w-[100vw] min-w-0 flex-col overflow-hidden border-r border-sidebar-border">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-sidebar-border px-4 pb-4 pt-[calc(1rem+env(safe-area-inset-top,0px))]">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-sidebar-foreground">NovelOS</div>
            <div className="mt-2 truncate text-sm font-medium text-sidebar-foreground">{projectName}</div>
            <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
              <span className={`h-1.5 w-1.5 rounded-full ${cloudState === "SYNCED" ? "bg-jade" : "bg-primary"}`} />
              {cloudState === "SYNCED" ? t("Cloud đã đồng bộ", "Cloud synced") : t("Local đang hiện hành", "Local is current")}
            </div>
          </div>
          <button type="button" data-navigation-close aria-label={t("Đóng điều hướng", "Close navigation")} onClick={onClose} className="relative z-10 grid h-11 w-11 shrink-0 place-items-center rounded-md border border-sidebar-border text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <StitchIcon name="close" className="text-[20px]" />
          </button>
        </div>
        <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] [-webkit-overflow-scrolling:touch]">
          <StudioNavigation projectId={projectId} destination={destination} view={view} onNavigate={onClose} onSelectRoute={onSelectRoute} />
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-sidebar-border pt-4"><ThemeToggle compact /><LanguageSwitcher compact /><AppLink href="/settings/account" onClick={onClose} className="inline-flex min-h-11 items-center rounded-md border border-sidebar-border px-3 py-2 text-xs text-sidebar-foreground">{t("Tài khoản", "Account")}</AppLink></div>
        </div>
      </aside>
    </div>
  );
}
