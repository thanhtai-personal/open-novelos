import { ArrowRight, FolderX, RefreshCcw, Repeat2, UserRoundCheck, UsersRound } from "lucide-react";
import { useAdminOverviewData } from "@/modules/admin-overview/presentation/hooks/useAdminOverviewData";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";

type Metric = { count: number | undefined; loading: boolean; error: boolean };

function value(metric: Metric) {
  if (metric.count !== undefined) return metric.count.toLocaleString();
  return metric.loading ? "…" : "—";
}

/**
 * Admin lane on Home: what needs an admin decision today, with one tap to the screen that resolves it.
 * Counts come from the same live queries as /admin; no story content is read.
 */
export function HomeAdminDesk() {
  const { t } = useUiLanguage();
  const { metrics, refresh, refreshing } = useAdminOverviewData();
  const rows = [
    { metric: metrics.access, href: "/admin/users", Icon: UserRoundCheck, title: t("Yêu cầu quyền Author", "Author access requests"), done: t("Không có yêu cầu chờ", "No pending requests"), todo: t("Chờ bạn duyệt", "Waiting for you") },
    { metric: metrics.ownerless, href: "/admin/projects", Icon: FolderX, title: t("Dự án chưa có chủ", "Projects without an owner"), done: t("Mọi dự án đã có tác giả", "Every project has an author"), todo: t("Cần gán tác giả", "Assign an author") },
    { metric: metrics.transfers, href: "/admin/projects", Icon: Repeat2, title: t("Chuyển quyền sở hữu", "Ownership transfers"), done: t("Không có yêu cầu", "No requests"), todo: t("Chờ tác giả đồng ý", "Awaiting author consent") },
  ];
  const open = rows.reduce((sum, row) => sum + (row.metric.count ?? 0), 0);
  return (
    <section className="rounded-lg border border-border bg-card" aria-labelledby="home-admin-desk">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2.5 sm:px-4 sm:py-3">
        <div>
          <div className="text-xs text-muted-foreground">{t("Quản trị", "Administration")}</div>
          <h3 id="home-admin-desk" className="mt-0.5 text-[15px] font-semibold text-foreground sm:mt-1 sm:text-base">
            {open > 0 ? t(`${open} việc cần bạn xử lý`, open > 1 ? `${open} items need you` : "1 item needs you") : t("Không có việc quản trị tồn đọng", "No admin work waiting")}
          </h3>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => void refresh()} disabled={refreshing} className="inline-flex min-h-11 items-center gap-1.5 rounded border border-border px-2.5 text-xs font-medium text-foreground hover:border-jade/40 disabled:opacity-50 sm:gap-2 sm:px-3">
            <RefreshCcw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />{t("Làm mới", "Refresh")}
          </button>
          <AppLink href="/admin" className="inline-flex min-h-11 items-center gap-1.5 rounded border border-border px-2.5 text-xs font-medium text-foreground hover:border-jade/40 sm:gap-2 sm:px-3">
            <UsersRound className="h-4 w-4" />{t("Trung tâm quản trị", "Admin center")}
          </AppLink>
        </div>
      </header>
      <div className="grid sm:grid-cols-3">
        {rows.map(({ metric, href, Icon, title, done, todo }) => {
          const hot = (metric.count ?? 0) > 0;
          return (
            <AppLink key={title} href={href} className="group flex min-h-11 items-center gap-2.5 border-b border-border px-3 py-2 last:border-b-0 hover:bg-background/40 sm:gap-3 sm:border-b-0 sm:border-r sm:px-4 sm:py-3 sm:last:border-r-0">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-md ${hot ? "bg-amber-ink/15 text-amber-ink" : "bg-jade/10 text-jade"}`}><Icon className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-muted-foreground">{title}</span>
                <span className="flex items-baseline gap-2">
                  <strong className="text-xl font-semibold tabular-nums text-foreground sm:text-2xl">{value(metric)}</strong>
                  <span className={`truncate text-xs ${hot ? "text-amber-ink" : "text-muted-foreground"}`}>{metric.error && metric.count === undefined ? t("Không tải được", "Unavailable") : hot ? todo : done}</span>
                </span>
              </span>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-jade" />
            </AppLink>
          );
        })}
      </div>
    </section>
  );
}
