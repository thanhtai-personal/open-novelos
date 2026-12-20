import type { MouseEvent } from "react";
import { NavigationDisclosure } from "@/modules/studio/presentation/components/NavigationDisclosure";
import { projectDestinationHref, type ProjectDestination } from "@/modules/studio/domain/studio-navigation-layout.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { StitchIcon } from "@/shared/presentation/StitchIcon";

type TreeItem = { key: string; labelVi: string; labelEn: string; destination: ProjectDestination; view?: string; defaultView?: string; icon: string; advanced?: boolean; };
type TreeGroup = { key: string; labelVi: string; labelEn: string; active: readonly ProjectDestination[]; icon: string; items: readonly TreeItem[]; };

const GROUPS: readonly TreeGroup[] = [
  { key: "write", labelVi: "Sáng tác", labelEn: "Create", active: ["write", "plan", "review", "bible"], icon: "edit_note", items: [
    { key: "write", labelVi: "Viết chương", labelEn: "Write", destination: "write", icon: "edit_note" },
    { key: "chapters", labelVi: "Danh sách chương", labelEn: "Chapter list", destination: "plan", view: "chapters", icon: "format_list_numbered" },
    { key: "outline", labelVi: "Dàn ý", labelEn: "Outline", destination: "plan", view: "outline", defaultView: "outline", icon: "account_tree" },
    { key: "review-gpt", labelVi: "Duyệt", labelEn: "Review", destination: "review", view: "gpt", defaultView: "gpt", icon: "fact_check" },
    { key: "canon", labelVi: "Tàng Thư Các", labelEn: "Library Pavilion", destination: "bible", view: "canon", defaultView: "canon", icon: "library_books" },
    { key: "library", labelVi: "Thư viện", labelEn: "Library", destination: "bible", view: "library", icon: "collections_bookmark" },
  ]},
  { key: "steps", labelVi: "Các bước khác", labelEn: "More writing steps", active: ["plan", "review", "publish"], icon: "list_alt", items: [
    { key: "ideas", labelVi: "Ý tưởng", labelEn: "Ideas", destination: "plan", view: "ideas", icon: "lightbulb" },
    { key: "review-raw", labelVi: "Bản thô", labelEn: "Raw", destination: "review", view: "raw", icon: "draft" },
    { key: "review-versions", labelVi: "Phiên bản", labelEn: "Versions", destination: "review", view: "versions", icon: "history" },
  ]},
  { key: "resources", labelVi: "Tra cứu thêm", labelEn: "More references", active: ["bible", "knowledge"], icon: "menu_book", items: [
    { key: "world", labelVi: "Thế giới", labelEn: "World", destination: "bible", view: "world", icon: "public" },
    { key: "timeline", labelVi: "Dòng thời gian", labelEn: "Timeline", destination: "bible", view: "timeline", icon: "timeline" },
    { key: "foreshadowing", labelVi: "Phục bút", labelEn: "Foreshadowing", destination: "bible", view: "foreshadowing", icon: "flare" },
    { key: "source", labelVi: "Nguồn tham chiếu", labelEn: "Sources", destination: "knowledge", view: "source", defaultView: "source", icon: "source" },
    { key: "style", labelVi: "Phong cách", labelEn: "Style", destination: "knowledge", view: "style", icon: "format_paint" },
  ]},
  { key: "operations", labelVi: "Phát hành & đồng bộ", labelEn: "Publish & sync", active: ["publish", "source-sync"], icon: "cloud_sync", items: [
    { key: "publish", labelVi: "Phát hành", labelEn: "Publishing", destination: "publish", icon: "publish" },
    { key: "storage", labelVi: "Nguồn & đồng bộ", labelEn: "Storage & sync", destination: "source-sync", icon: "cloud_sync" },
  ]},
  { key: "settings", labelVi: "Công cụ nâng cao", labelEn: "Advanced tools", active: ["quality", "statistics", "settings", "skills", "ai-config"], icon: "settings", items: [
    { key: "quality-audit", labelVi: "Kiểm tra nội dung", labelEn: "Content checks", destination: "quality", view: "audit", defaultView: "audit", icon: "fact_check" },
    { key: "quality-health", labelVi: "Sức khỏe dữ liệu", labelEn: "Data health", destination: "quality", view: "health", icon: "monitor_heart" },
    { key: "statistics", labelVi: "Thống kê", labelEn: "Insights", destination: "statistics", icon: "analytics" },
    { key: "general", labelVi: "Trung tâm công cụ", labelEn: "Tool center", destination: "settings", icon: "dashboard_customize" },
    { key: "ai", labelVi: "Cấu hình AI", labelEn: "AI", destination: "ai-config", icon: "smart_toy" },
  ]},
];

export function StudioNavigation({ projectId, destination, view, onNavigate, onSelectRoute }: { projectId: string; destination: ProjectDestination; view?: string; onNavigate?: () => void; onSelectRoute?: (destination: ProjectDestination, view?: string) => void; }) {
  const { t } = useUiLanguage();
  const handleSelect = (event: MouseEvent<HTMLAnchorElement>, nextDestination: ProjectDestination, nextView?: string) => {
    if (onSelectRoute) { event.preventDefault(); onSelectRoute(nextDestination, nextView); }
    onNavigate?.();
  };

  return (
    <nav className="space-y-4" aria-label={t("Điều hướng dự án", "Project navigation")}>
      <AppLink href="/projects" activeOptions={{ exact: true }} onClick={onNavigate} className="flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-sm text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <StitchIcon name="arrow_back" className="text-[20px]" />
        <span>{t("Tất cả dự án", "Back to projects")}</span>
      </AppLink>

      <div className="grid gap-0.5">
        <AppLink href={projectDestinationHref(projectId, "overview")} onClick={(event) => handleSelect(event, "overview")} aria-current={destination === "overview" ? "page" : undefined} className={`flex min-h-10 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${destination === "overview" ? "bg-primary/[.09] font-medium text-foreground shadow-[inset_2px_0_0_var(--primary)]" : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"}`}>
          <StitchIcon name="space_dashboard" className={`text-[20px] ${destination === "overview" ? "text-primary" : ""}`} />
          <span>{t("Tổng quan dự án", "Project overview")}</span>
        </AppLink>
      </div>

      {GROUPS.map((group) => {
        const groupActive = group.items.some((item) =>
          item.destination === destination &&
          (!item.view || item.view === view || (!view && item.defaultView === item.view)));
        return (
          <NavigationDisclosure key={group.key} label={t(group.labelVi, group.labelEn)} icon={group.icon} active={groupActive} defaultOpen={group.key === "write"}>
            <div className="ml-4 mt-1 grid gap-0.5 border-l border-sidebar-border pl-2">
              {group.items.map((item) => {
                const viewMatches = item.view ? view === item.view || (!view && item.defaultView === item.view) : true;
                const active = item.destination === destination && viewMatches;
                return (
                  <AppLink key={item.key} href={projectDestinationHref(projectId, item.destination, item.view)} onClick={(event) => handleSelect(event, item.destination, item.view)} aria-current={active ? "page" : undefined} className={`flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${active ? "bg-primary/[.09] font-medium text-foreground shadow-[inset_2px_0_0_var(--primary)]" : item.advanced ? "text-muted-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground" : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"}`}>
                    <StitchIcon name={item.icon} className={`text-[18px] ${active ? "text-primary" : ""}`} />
                    <span className="min-w-0 flex-1 break-words leading-snug">{t(item.labelVi, item.labelEn)}</span>
                  </AppLink>
                );
              })}
              {group.key === "settings" ? (
                <AppLink href="/admin/skills" onClick={onNavigate}
                  className="flex min-h-9 items-center gap-2 rounded-md px-2 text-[13px] text-muted-foreground transition-colors hover:bg-sidebar-accent/50 hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  <StitchIcon name="auto_awesome" className="text-[18px]" />
                  <span>{t("Kỹ năng AI", "AI skills")}</span>
                </AppLink>
              ) : null}
            </div>
          </NavigationDisclosure>
        );
      })}
    </nav>
  );
}
