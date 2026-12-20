import { ArrowUpRight, BookOpenText, Bot, Music2, ChartNoAxesCombined, FolderKanban, Sparkles, Users } from "lucide-react";
import { AppLink } from "@/shared/presentation/AppLink";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function AdminOverviewShortcuts() {
  const { t } = useUiLanguage();
  const links = [
    { href: "/admin/users", label: t("Người dùng & quyền", "People & access"), Icon: Users },
    { href: "/admin/projects", label: t("Dự án & sở hữu", "Projects & ownership"), Icon: FolderKanban },
    { href: "/admin/skills", label: t("Tài nguyên sáng tác", "Creative resources"), Icon: Sparkles },
    { href: "/admin/analytics", label: t("Thống kê sản phẩm", "Product analytics"), Icon: ChartNoAxesCombined },
    { href: "/settings/admin-gpts", label: t("GPT quản trị", "Admin GPT"), Icon: Bot },
    { href: "/admin/settings/landing", label: t("Cài đặt Landing", "Landing settings"), Icon: Music2 },
    { href: "/admin/docs", label: t("Tài liệu nội bộ", "Internal docs"), Icon: BookOpenText },
  ];

  return (
    <section aria-labelledby="admin-shortcuts-title" className="mt-7">
      <div className="mb-4">
        <div className="text-[11px] font-medium uppercase tracking-[.12em] text-primary">
          {t("Điều hướng", "Navigation")}
        </div>
        <h2 id="admin-shortcuts-title" className="mt-1 text-lg font-semibold text-foreground">
          {t("Khu vực quản trị", "Administration tools")}
        </h2>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {links.map(({ href, label, Icon }) => (
          <AppLink
            key={href}
            href={href}
            className="group flex min-h-20 items-center gap-3 rounded-lg border border-border bg-card/70 px-4 py-4 transition-colors hover:border-primary/40 hover:bg-card/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
              <Icon className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{label}</span>
            <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
          </AppLink>
        ))}
      </div>
    </section>
  );
}
