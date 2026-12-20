import { Activity, ArrowRight, BarChart3, BookOpenCheck, CloudUpload, Cpu, Settings2, ShieldCheck, Wrench } from "lucide-react";
import type { ReactNode } from "react";
import type { StudioTab } from "@/modules/studio/domain/studio.view-types";
import { PROJECT_TOOL_CATEGORIES, PROJECT_TOOL_ENTRIES } from "@/modules/studio/domain/project-tool-directory.mjs";
import type { ProjectToolKey } from "@/modules/studio/domain/project-tool-directory.mjs";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";

const icons = {
  publishing: BookOpenCheck,
  sync: CloudUpload,
  ai: Cpu,
  audit: ShieldCheck,
  health: Activity,
  statistics: BarChart3,
  settings: Settings2,
} satisfies Record<ProjectToolKey, typeof Wrench>;

export function ProjectToolsDirectory({
  onSelectTab,
  integrations,
}: {
  onSelectTab: (tab: StudioTab) => void;
  integrations?: ReactNode;
}) {
  const { t } = useUiLanguage();
  return (
    <section className="grid min-w-0 gap-4 rounded-md border border-border bg-card/70 px-3 py-4 sm:px-5" aria-labelledby="project-tool-directory-heading">
      <header className="flex min-w-0 items-start gap-3">
        <Wrench className="mt-1 h-5 w-5 shrink-0 text-jade" aria-hidden="true" />
        <div className="min-w-0">
          <h2 id="project-tool-directory-heading" className="text-lg font-semibold text-foreground">{t("Trung tâm công cụ dự án", "Project tool center")}</h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {t("Mỗi mục mở đúng màn hình chuyên trách, không tự chạy tác vụ. Bạn có thể viết chương mà không cần mở bất kỳ công cụ nào.", "Each shortcut opens its existing dedicated screen without executing an action. Writing never requires these tools.")}
          </p>
        </div>
      </header>
      {PROJECT_TOOL_CATEGORIES.map((group) => (
        <div key={group.key} className="grid gap-2">
          <div className="border-b border-border pb-2">
            <h3 className="text-sm font-semibold text-foreground">{t(group.vi, group.en)}</h3>
            <p className="mt-0.5 text-[11px] leading-5 text-muted-foreground">{t(group.descriptionVi, group.descriptionEn)}</p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {PROJECT_TOOL_ENTRIES.filter((item) => item.category === group.key).map((item) => {
              const Icon = icons[item.key];
              const common = "group flex min-h-20 min-w-0 items-start gap-3 rounded-md border border-border bg-background/55 p-3 text-left transition-colors hover:border-jade/40 hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";
              const content = <>
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-jade" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-semibold text-foreground">{t(item.vi, item.en)}</span>
                  <span className="mt-1 block text-[11px] leading-5 text-muted-foreground">{t(item.descriptionVi, item.descriptionEn)}</span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-foreground" aria-hidden="true" />
              </>;
              return item.tab === "settings" ? (
                <a key={item.key} href="#project-settings-details" className={common} aria-label={t("Đi đến thiết lập dự án phía dưới", "Jump to project settings below")}>{content}</a>
              ) : (
                <button key={item.key} type="button" className={common} onClick={() => onSelectTab(item.tab)}>{content}</button>
              );
            })}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
        <p className="text-xs leading-5 text-muted-foreground">
          {t("Thư viện Skill và các tích hợp được quản lý riêng; mở liên kết không tự tải hay đồng bộ dữ liệu.", "Skills and integrations are managed separately; following a link never automatically imports or syncs data.")}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <AppLink href="/admin/skills"
            className="inline-flex min-h-9 items-center rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
            {t("Mở thư viện Skill", "Open skills library")}
          </AppLink>
          {integrations}
        </div>
      </div>
    </section>
  );
}
