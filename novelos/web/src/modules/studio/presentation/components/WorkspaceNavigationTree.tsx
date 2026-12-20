import { NavigationDisclosure } from "@/modules/studio/presentation/components/NavigationDisclosure";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { StitchIcon } from "@/shared/presentation/StitchIcon";

export type WorkspaceSection =
  | "home"
  | "projects"
  | "ideas"
  | "workspace-sync"
  | "skills"
  | "settings"
  | "github-mcp"
  | "notion-mcp"
  | "guide"
  | "admin"
  | "admin-overview"
  | "admin-skills"
  | "analytics"
  | "admin-docs"
  | "admin-users"
  | "admin-gpts"
  | "admin-landing";

type NavigationItemProps = {
  href: string;
  label: string;
  active: boolean;
  icon: string;
  onNavigate?: () => void;
};

export function WorkspaceNavigationTree({
  active,
  isAdmin,
  onNavigate,
}: {
  active: WorkspaceSection;
  isAdmin: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useUiLanguage();
  const adminActive = [
    "admin-overview",
    "admin",
    "admin-skills",
    "analytics",
    "admin-docs",
    "admin-users",
    "admin-gpts",
    "admin-landing",
  ].includes(active);
  const projectsActive = ["projects", "ideas"].includes(active);
  const integrationsActive = ["workspace-sync", "github-mcp", "notion-mcp"].includes(active);
  const systemActive = ["admin-docs", "admin-gpts", "admin-landing"].includes(active);

  return (
    <nav
      className="space-y-5"
      aria-label={t("Điều hướng NovelOS", "NovelOS navigation")}
    >
      <div className="grid gap-1">
        <TreeLink
          href="/dashboard"
          label={t("Trang chủ", "Home")}
          active={active === "home"}
          icon="home"
          onNavigate={onNavigate}
        />
        <NavigationDisclosure
          label={t("Dự án", "Projects")}
          icon="folder_open"
          active={projectsActive}
        >
          <div className="ml-4 mt-1 grid gap-0.5 border-l border-sidebar-border pl-2">
            <SubLink
              href="/projects"
              label={t("Tất cả dự án", "All projects")}
              active={active === "projects"}
              icon="folder_open"
              onNavigate={onNavigate}
            />
            <SubLink
              href="/ideas"
              label={t("Ý tưởng", "Ideas")}
              active={active === "ideas"}
              icon="lightbulb"
              onNavigate={onNavigate}
            />
          </div>
        </NavigationDisclosure>
        {!isAdmin ? (
          <TreeLink
            href="/admin/skills"
            label={t("Tài nguyên", "Resources")}
            active={active === "skills"}
            icon="auto_awesome"
            onNavigate={onNavigate}
          />
        ) : null}
      </div>

      {isAdmin ? (
        <NavigationDisclosure
          label={t("Quản trị hệ thống", "System administration")}
          icon="admin_panel_settings"
          active={adminActive}
        >
          <div className="ml-4 mt-1 grid gap-0.5 border-l border-sidebar-border pl-2">
            <SubLink
              href="/admin"
              label={t("Tổng quan", "Overview")}
              active={active === "admin-overview"}
              icon="dashboard"
              onNavigate={onNavigate}
            />
            <SubLink
              href="/admin/users"
              label={t("Người dùng & quyền", "People & access")}
              active={active === "admin-users"}
              icon="manage_accounts"
              onNavigate={onNavigate}
            />
            <SubLink
              href="/admin/projects"
              label={t("Dự án & sở hữu", "Projects & ownership")}
              active={active === "admin"}
              icon="folder_managed"
              onNavigate={onNavigate}
            />
            <SubLink
              href="/admin/skills"
              label={t("Tài nguyên sáng tác", "Creative resources")}
              active={active === "admin-skills"}
              icon="auto_awesome"
              onNavigate={onNavigate}
            />
            <SubLink
              href="/admin/analytics"
              label={t("Phân tích sản phẩm", "Product analytics")}
              active={active === "analytics"}
              icon="analytics"
              onNavigate={onNavigate}
            />
            <NavigationDisclosure
              label={t("Hệ thống", "System")}
              icon="settings"
              active={systemActive}
              compact
            >
              <div className="ml-4 grid gap-0.5 border-l border-sidebar-border pl-2">
                <SubLink
                  href="/settings/admin-gpts"
                  label={t("GPT quản trị", "Admin GPT")}
                  active={active === "admin-gpts"}
                  icon="smart_toy"
                  onNavigate={onNavigate}
                />
                <SubLink
                  href="/admin/settings/landing"
                  label={t("Cài đặt Landing", "Landing settings")}
                  active={active === "admin-landing"}
                  icon="music_note"
                  onNavigate={onNavigate}
                />
                <SubLink
                  href="/admin/docs"
                  label={t("Tài liệu nội bộ", "Internal docs")}
                  active={active === "admin-docs"}
                  icon="menu_book"
                  onNavigate={onNavigate}
                />
              </div>
            </NavigationDisclosure>
          </div>
        </NavigationDisclosure>
      ) : null}

      <div className="border-t border-sidebar-border pt-4">
        <NavigationDisclosure
          label={t("Tích hợp & vận hành", "Integrations & operations")}
          icon="hub"
          active={integrationsActive}
        >
          <div className="ml-4 mt-1 grid gap-0.5 border-l border-sidebar-border pl-2">
            <SubLink href="/workspace-sync" label={t("Nguồn & đồng bộ", "Storage & sync")}
              active={active === "workspace-sync"} icon="cloud_sync" onNavigate={onNavigate} />
            <SubLink href="/settings/github-mcp" label="GitHub"
              active={active === "github-mcp"} icon="hub" onNavigate={onNavigate} />
            <SubLink href="/settings/notion-sync" label="Notion"
              active={active === "notion-mcp"} icon="hub" onNavigate={onNavigate} />
          </div>
        </NavigationDisclosure>
      </div>

      <div className="border-t border-sidebar-border pt-4">
        <NavigationDisclosure
          label={t("Trợ giúp", "Help")}
          icon="help"
          active={active === "guide"}
        >
          <div className="ml-4 mt-1 grid gap-0.5 border-l border-sidebar-border pl-2">
            <SubLink
              href="/guide"
              label={t("Hướng dẫn quy trình", "Workflow guide")}
              active={active === "guide"}
              icon="menu_book"
              onNavigate={onNavigate}
            />
            <SubLink
              href="/rules"
              label={t("Luật lệ", "Rules")}
              active={false}
              icon="gavel"
              onNavigate={onNavigate}
            />
          </div>
        </NavigationDisclosure>
        <TreeLink
          href="/settings/account"
          label={t("Tài khoản", "Account")}
          active={active === "settings"}
          icon="account_circle"
          onNavigate={onNavigate}
        />
      </div>
    </nav>
  );
}

function TreeLink({
  href,
  label,
  active,
  icon,
  onNavigate,
}: NavigationItemProps) {
  return (
    <AppLink
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-10 items-center gap-2 rounded-md px-2.5 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${active ? "bg-primary/[.08] font-medium text-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"}`}
    >
      <StitchIcon
        name={icon}
        className={`text-[20px] ${active ? "text-primary" : ""}`}
      />
      <span>{label}</span>
    </AppLink>
  );
}

function SubLink({
  href,
  label,
  active,
  icon,
  onNavigate,
}: NavigationItemProps) {
  return (
    <AppLink
      href={href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-9 items-center gap-2 rounded-md px-2 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${active ? "bg-primary/[.08] font-medium text-foreground" : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"}`}
    >
      <StitchIcon
        name={icon}
        className={`text-[18px] ${active ? "text-primary" : ""}`}
      />
      <span className="min-w-0 truncate">{label}</span>
    </AppLink>
  );
}
