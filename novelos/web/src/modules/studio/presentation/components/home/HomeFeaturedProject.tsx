import {
  ArrowRight,
  BookOpenText,
  GitBranch,
  Lightbulb,
  PenLine,
} from "lucide-react";
import type { ProjectListItem } from "@/modules/studio/presentation/hooks/useProjects";
import { HomeMetric } from "@/modules/studio/presentation/components/home/HomeDashboardSupport";
import { statusLabel } from "@/modules/studio/presentation/utils/studio-formatters";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";

export function HomeFeaturedProject({
  featured,
  writeHref,
  reviewHref,
  isRecentlyOpened,
  projectCount,
  localCount,
  cloudCount,
  planHref,
  contextHref,
  ideasHref,
  overviewHref,
}: {
  featured: ProjectListItem;
  writeHref: string;
  reviewHref: string;
  isRecentlyOpened: boolean;
  projectCount: number;
  localCount: number;
  cloudCount: number;
  planHref: string;
  contextHref: string;
  ideasHref: string;
  overviewHref: string;
}) {
  const { language, t } = useUiLanguage();
  return (
    <section className="home-featured-work mt-4 overflow-hidden rounded-lg border border-border bg-card p-4 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <div className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[.14em] text-jade">
          <span className="h-2.5 w-2.5 rounded-full bg-jade" />
          {isRecentlyOpened
            ? t("Tác phẩm vừa mở", "Recently opened project")
            : t("Tác phẩm có thể tiếp tục", "Suggested project")}
          <span className="text-muted-foreground">
            /{" "}
            {featured.source === "local"
              ? t("Cục bộ", "Local")
              : "NovelOS Cloud"}
          </span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[11px] uppercase">
          <span className="rounded border border-border bg-panel px-2 py-1 text-muted-foreground">
            {statusLabel(featured.status, language)}
          </span>
          <span className="rounded border border-jade/20 bg-jade/[.07] px-2 py-1 text-jade">
            {featured.source.toUpperCase()}
          </span>
        </div>
      </header>

      <div className="grid gap-5 pt-4 lg:grid-cols-12 lg:items-stretch">
        <div className="lg:col-span-7">
          <div className="flex flex-wrap items-baseline gap-3">
            <h3 className="xianxia-literary text-3xl font-medium leading-none tracking-[-.04em] text-foreground sm:text-4xl">
              {featured.name}
            </h3>
            <span className="font-mono text-[11px] uppercase tracking-[.12em] text-primary">
              {t("Không gian sáng tác", "Writing workspace")}
            </span>
          </div>
          <p className="mt-3 max-w-2xl text-xs leading-6 text-muted-foreground sm:text-sm">
            {featured.description ||
              t(
                "Không gian sáng tác giữ bản thảo, kế hoạch, canon và các quyết định duyệt trong cùng một project.",
                "This writing space keeps manuscript, planning, canon, and review decisions in one project.",
              )}
          </p>

          <div className="mt-4 rounded border border-border bg-background px-3 py-2.5">
            <div className="flex items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-[.13em] text-muted-foreground">
              <span className="text-primary">
                {t("Vị trí hiện thời", "Current location")}
              </span>
              <span>{featured.source === "local" ? t("Cục bộ", "Local") : t("Đám mây", "Cloud")}</span>
            </div>
            <div className="mt-2 truncate text-sm text-foreground/85">
              {featured.locationLabel}
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <AppLink
              href={writeHref}
              className="xianxia-primary-action inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm font-semibold"
            >
              <PenLine className="h-4 w-4" />
              {t("Tiếp tục viết", "Continue writing")}
              <ArrowRight className="h-4 w-4" />
            </AppLink>
            <AppLink
              href={planHref}
              className="xianxia-toolbar-control inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm"
            >
              <GitBranch className="h-4 w-4" />
              {t("Xem Dàn ý & Phân cảnh", "Open outline & scenes")}
            </AppLink>
            <AppLink
              href={ideasHref}
              className="xianxia-toolbar-control inline-flex min-h-11 items-center justify-center gap-2 px-5 text-sm"
            >
              <Lightbulb className="h-4 w-4" />
              {t("Quản lý ý tưởng", "Manage ideas")}
            </AppLink>
            <AppLink
              href={reviewHref}
              className="inline-flex min-h-11 items-center justify-center gap-2 px-3 text-sm text-jade hover:text-foreground"
            >
              <BookOpenText className="h-4 w-4" />
              {t("Duyệt đề xuất", "Review proposals")}
              <ArrowRight className="h-3.5 w-3.5" />
            </AppLink>
            <AppLink
              href={contextHref}
              className="inline-flex min-h-11 items-center justify-center gap-2 px-3 text-sm text-muted-foreground hover:text-foreground"
            >
              <BookOpenText className="h-4 w-4" />
              {t("Ngọc Giản tra cứu", "Open Canon context")}
              <ArrowRight className="h-3.5 w-3.5" />
            </AppLink>
          </div>
        </div>

        <aside className="border-t border-border pt-4 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
          <div className="flex items-center justify-between gap-3">
            <div className="editorial-section-label">
              {t("Trạng thái cần chú ý", "Immediate attention")}
            </div>
            <span className="font-mono text-[11px] uppercase text-primary">
              {projectCount} {t("tác phẩm", "works")}
            </span>
          </div>
          <div className="mt-3 rounded border border-border bg-background p-3">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-[11px] uppercase tracking-[.1em] text-primary">
                {t("Nguồn hiện hành", "Current source")}
              </span>
              <span className="font-mono text-[11px] uppercase text-jade">
                {featured.source}
              </span>
            </div>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {featured.source === "local"
                ? t(
                    "Bản thảo hiện mở từ workspace Local. Đồng bộ Cloud chỉ xảy ra khi tác giả chủ động.",
                    "The current manuscript is opened from the Local workspace. Cloud sync remains deliberate.",
                  )
                : t(
                    "Tác phẩm đang mở từ Cloud. Mở project để xem các khả năng khả dụng của workspace này.",
                    "This work is opened from Cloud. Open the project to inspect the available workspace capabilities.",
                  )}
            </p>
            <AppLink
              href={overviewHref}
              className="mt-3 inline-flex items-center gap-2 border-t border-border pt-2.5 text-xs text-primary hover:text-foreground"
            >
              {t("Mở tổng quan tác phẩm", "Open project overview")}
              <ArrowRight className="h-3.5 w-3.5" />
            </AppLink>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            <HomeMetric
              label={t("Cục bộ", "Local")}
              value={String(localCount)}
              tone="jade"
            />
            <HomeMetric
              label={t("Đám mây", "Cloud")}
              value={String(cloudCount)}
              tone="indigo"
            />
            <HomeMetric
              label={t("Tổng", "Total")}
              value={String(projectCount)}
              tone="amber"
            />
          </div>
        </aside>
      </div>
    </section>
  );
}
