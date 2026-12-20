import { BarChart3, BookOpenText, Bot, FolderKanban, Sparkles, UserCog } from "lucide-react";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";

export type AdminSection =
  | "admin"
  | "admin-users"
  | "analytics"
  | "admin-skills"
  | "admin-docs"
  | "admin-gpts";

const ITEMS = [
  { id: "admin", href: "/admin/projects", labelVi: "Dự án", labelEn: "Projects", Icon: FolderKanban },
  { id: "admin-users", href: "/admin/users", labelVi: "Người dùng", labelEn: "Users", Icon: UserCog },
  { id: "analytics", href: "/admin/analytics", labelVi: "Thống kê", labelEn: "Analytics", Icon: BarChart3 },
  { id: "admin-skills", href: "/admin/skills", labelVi: "Tài nguyên", labelEn: "Resources", Icon: Sparkles },
  { id: "admin-docs", href: "/admin/docs", labelVi: "Tài liệu", labelEn: "Docs", Icon: BookOpenText },
  { id: "admin-gpts", href: "/settings/admin-gpts", labelVi: "GPT quản trị", labelEn: "Admin GPT", Icon: Bot },
] as const;

export function AdminSectionNavigation({ active }: { active: AdminSection }) {
  const { t } = useUiLanguage();

  return (
    <nav
      className="mb-6 border-b border-border/70"
      aria-label={t("Điều hướng quản trị", "Admin navigation")}
    >
      <div className="flex flex-wrap items-end gap-x-1 gap-y-1">
        {ITEMS.map(({ id, href, labelVi, labelEn, Icon }) => {
          const isActive = active === id;
          return (
            <AppLink
              key={id}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={`relative inline-flex min-h-10 items-center gap-2 px-3 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset ${
                isActive
                  ? "font-medium text-primary after:absolute after:inset-x-2 after:-bottom-px after:h-px after:bg-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">{t(labelVi, labelEn)}</span>
              {isActive ? <span className="sr-only">{t("Đang mở", "Current")}</span> : null}
            </AppLink>
          );
        })}
      </div>
    </nav>
  );
}
