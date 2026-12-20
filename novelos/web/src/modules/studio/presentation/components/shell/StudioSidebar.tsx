import type { ProjectDestination } from "@/modules/studio/domain/studio-navigation-layout.mjs";
import { StudioNavigation } from "@/modules/studio/presentation/components/shell/StudioNavigation";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { StitchIcon } from "@/shared/presentation/StitchIcon";
import novelOsMark from "@/assets/brand/novelos-mark-128.png";

export function StudioSidebar({ projectId, projectName, cloudState, destination, view, collapsed, onToggle, onSelectRoute }: {
  projectId: string; projectName: string; cloudState: string; destination: ProjectDestination; view?: string; collapsed: boolean; onToggle: () => void; onSelectRoute?: (destination: ProjectDestination, view?: string) => void;
}) {
  const { t } = useUiLanguage();
  const synced = cloudState === "SYNCED";
  return (
    <aside className={`xianxia-sidebar !fixed inset-y-0 left-0 top-0 !z-50 hidden border-r border-sidebar-border bg-sidebar transition-[width] duration-300 motion-reduce:transition-none lg:flex lg:flex-col ${collapsed ? "w-[4.25rem]" : "w-64"}`}>
      <div className="border-b border-sidebar-border px-3 py-4">
        {collapsed ? (
          <div className="mx-auto grid h-9 w-9 place-items-center" title="NovelOS">
            <img
              src={novelOsMark}
              alt="NovelOS"
              width={36}
              height={36}
              loading="eager"
              className="h-9 w-9 object-contain"
            />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2.5 px-1">
              <img
                src={novelOsMark}
                alt=""
                width={28}
                height={28}
                loading="eager"
                className="h-7 w-7 shrink-0 object-contain"
              />
              <span className="text-[15px] font-semibold tracking-tight text-sidebar-foreground">NovelOS</span>
              <span className="ml-auto rounded-full border border-sidebar-border px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{t("Thư phòng", "Studio")}</span>
            </div>
            <div className="mt-4 rounded-2xl border border-sidebar-border/80 bg-gradient-to-br from-primary/[.07] via-transparent to-amber-ink/[.05] px-3.5 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,.35)]">
              <div className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted-foreground">{t("Dự án", "Project")}</div>
              <div title={projectName} className="mt-1 line-clamp-2 break-words text-sm font-semibold leading-snug text-sidebar-foreground">{projectName}</div>
              <div className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
                <span className={`h-1.5 w-1.5 rounded-full ${synced ? "bg-success" : "bg-amber-ink"}`} />
                <span>{synced ? t("Cloud đã đồng bộ", "Cloud synced") : t("Local đang hiện hành", "Local is current")}</span>
              </div>
            </div>
          </>
        )}
      </div>

      <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin] ${collapsed ? "px-2 py-3" : "px-3 py-4"}`}>
        {collapsed ? (
          <button type="button" onClick={onToggle} aria-label={t("Mở rộng điều hướng", "Expand navigation")} className="grid h-10 w-full place-items-center rounded-lg text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <StitchIcon name="left_panel_open" className="text-[20px]" />
          </button>
        ) : (
          <StudioNavigation projectId={projectId} destination={destination} view={view} onSelectRoute={onSelectRoute} />
        )}
      </div>

      {!collapsed ? (
        <div className="border-t border-sidebar-border p-2">
          <button type="button" onClick={onToggle} className="flex h-10 w-full items-center gap-2 rounded-lg px-2.5 text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            <StitchIcon name="left_panel_close" className="text-[20px]" />
            <span>{t("Thu gọn", "Collapse")}</span>
          </button>
        </div>
      ) : null}
    </aside>
  );
}
