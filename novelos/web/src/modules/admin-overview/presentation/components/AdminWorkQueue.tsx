import { ArrowUpRight, FolderX, UserRoundCheck, UsersRound } from "lucide-react";
import { AppLink } from "@/shared/presentation/AppLink";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export type AdminMetric = {
  count: number | undefined;
  loading: boolean;
  error: boolean;
};

type Props = {
  access: AdminMetric;
  ownerless: AdminMetric;
  transfers: AdminMetric;
};

function MetricValue({ metric }: { metric: AdminMetric }) {
  const { t } = useUiLanguage();
  const unavailable = metric.error && metric.count === undefined;
  return (
    <span className="flex flex-wrap items-baseline gap-2">
      <strong className="font-mono text-3xl font-semibold tabular-nums tracking-tight text-foreground">
        {metric.count === undefined ? "—" : metric.count.toLocaleString()}
      </strong>
      <span className="text-[11px] text-muted-foreground" role="status">
        {unavailable
          ? t("Không tải được", "Unavailable")
          : metric.loading
            ? t("Đang cập nhật", "Updating")
            : metric.count === undefined
              ? t("Chưa có dữ liệu", "No data")
              : t("Cần theo dõi", "To review")}
      </span>
    </span>
  );
}

export function AdminWorkQueue({ access, ownerless, transfers }: Props) {
  const { t } = useUiLanguage();
  const rows = [
    {
      id: "access",
      label: t("Yêu cầu cấp quyền tác giả", "Author access requests"),
      description: t("Duyệt hoặc từ chối quyền Editor.", "Approve or reject Editor access."),
      href: "/admin/users",
      metric: access,
      Icon: UserRoundCheck,
    },
    {
      id: "ownerless",
      label: t("Dự án chưa có tác giả", "Projects without an owner"),
      description: t("Gán chủ sở hữu cho dự án vô chủ.", "Assign owners to unclaimed projects."),
      href: "/admin/projects",
      metric: ownerless,
      Icon: FolderX,
    },
    {
      id: "transfers",
      label: t("Yêu cầu chuyển quyền đang chờ", "Ownership transfers awaiting review"),
      description: t("Theo dõi việc tác giả chấp thuận.", "Track author consent before ownership changes."),
      href: "/admin/projects",
      metric: transfers,
      Icon: UsersRound,
    },
  ] as const;

  return (
    <section aria-labelledby="admin-queue-title" className="overflow-hidden rounded-xl border border-border bg-card/70">
      <header className="border-b border-border px-5 py-5 sm:px-6">
        <div className="mb-1 text-[11px] font-medium uppercase tracking-[.12em] text-primary">
          {t("Ưu tiên", "Priorities")}
        </div>
        <h2 id="admin-queue-title" className="text-lg font-semibold text-foreground">
          {t("Công việc cần xử lý", "Work requiring attention")}
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {t("Số liệu trực tiếp từ các danh sách quản trị.", "Counts from live administration records.")}
        </p>
      </header>
      <div className="divide-y divide-border">
        {rows.map(({ id, label, description, href, metric, Icon }) => (
          <AppLink
            key={id}
            href={href}
            className="group flex min-w-0 flex-wrap items-center gap-4 px-5 py-4 transition-colors hover:bg-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary sm:flex-nowrap sm:px-6"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-border bg-background/70 text-primary">
              <Icon className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-foreground">{label}</span>
              <span className="mt-1 block text-xs leading-5 text-muted-foreground">{description}</span>
            </span>
            <MetricValue metric={metric} />
            <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" aria-hidden="true" />
          </AppLink>
        ))}
      </div>
    </section>
  );
}
