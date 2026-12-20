import { RefreshCcw, ShieldCheck, UsersRound } from "lucide-react";
import { AdminWorkQueue } from "@/modules/admin-overview/presentation/components/AdminWorkQueue";
import { AdminOverviewShortcuts } from "@/modules/admin-overview/presentation/components/AdminOverviewShortcuts";
import { useAdminOverviewData } from "@/modules/admin-overview/presentation/hooks/useAdminOverviewData";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";

export function AdminOverviewPage() {
  const { t } = useUiLanguage();
  const { metrics, refreshing, refresh } = useAdminOverviewData();
  const usersValue = metrics.users.count === undefined
    ? "—"
    : metrics.users.count.toLocaleString();

  return (
    <WorkspaceShell
      active="admin-overview"
      title={t("Tổng quan quản trị", "Administration overview")}
      description={t("Theo dõi công việc vận hành NovelOS.", "Track NovelOS administrative work.")}
    >
      <div className="mx-auto max-w-7xl pb-8">
        <EditorialPageHeader
          eyebrow={t("NovelOS · Quản trị hệ thống", "NovelOS · System administration")}
          title={
            <span className="inline-flex items-center gap-3">
              <ShieldCheck className="h-8 w-8 shrink-0 text-primary" aria-hidden="true" />
              {t("Trung tâm điều hành", "Administration center")}
            </span>
          }
          description={t(
            "Tập trung các yêu cầu cần xử lý và công cụ vận hành. Nội dung truyện riêng tư không được hiển thị tại đây.",
            "Work queues and operational tools in one place. Private story content is never shown here.",
          )}
          actions={
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-secondary px-4 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-accent disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <RefreshCcw className={`h-4 w-4 ${refreshing ? "animate-spin motion-reduce:animate-none" : ""}`} aria-hidden="true" />
              {t("Làm mới dữ liệu", "Refresh data")}
            </button>
          }
        />
        <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(16rem,.75fr)]">
          <AdminWorkQueue
            access={metrics.access}
            ownerless={metrics.ownerless}
            transfers={metrics.transfers}
          />
          <section className="xianxia-panel relative flex flex-col justify-between overflow-hidden p-6" aria-label={t("Tổng quan người dùng", "User overview")}>
            <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-indigo-ink/15 blur-2xl" />
            <div className="relative">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-primary/25 bg-gradient-to-br from-primary/20 to-indigo-ink/15 text-primary">
                <UsersRound className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="text-sm text-muted-foreground">{t("Người dùng đã quản lý", "Managed accounts")}</p>
              <strong className="mt-3 block text-5xl font-semibold tabular-nums tracking-[-0.04em] text-foreground">
                {usersValue}
              </strong>
              <p className="mt-3 text-xs leading-5 text-muted-foreground" role="status">
                {metrics.users.error && metrics.users.count === undefined
                  ? t("Không lấy được số liệu từ máy chủ.", "Unable to load server count.")
                  : metrics.users.loading
                    ? t("Đang cập nhật số liệu…", "Updating count…")
                    : metrics.users.count === undefined
                      ? t("Chưa có dữ liệu.", "No data available.")
                      : t("Tổng số tài khoản, không chỉ trang đầu danh sách.", "Server total across all pages.")}
              </p>
            </div>
          </section>
        </div>
        <AdminOverviewShortcuts />
      </div>
    </WorkspaceShell>
  );
}
