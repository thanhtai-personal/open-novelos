import {
  createContext,
  useContext,
  useLayoutEffect,
  useEffect,
  type ReactNode,
} from "react";
import novelOsMark from "@/assets/brand/novelos-mark.png";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { usesPersistentWorkspaceShell } from "@/modules/studio/domain/workspace-shell-route-policy.mjs";
import { rememberLastOpenedProject } from "@/modules/studio/domain/author-project-navigation";
import {
  WorkspaceNavigationTree,
  type WorkspaceSection,
} from "@/modules/studio/presentation/components/WorkspaceNavigationTree";
import { useWorkspaceShellNavigation } from "@/modules/studio/presentation/hooks/useWorkspaceShellNavigation";
import { useWorkspaceShellRegistration } from "@/modules/studio/presentation/hooks/useWorkspaceShellRegistration";
import { LanguageSwitcher } from "@/shared/i18n/LanguageSwitcher";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { BuyMeACoffeeButton } from "@/shared/presentation/BuyMeACoffeeButton";
import { StitchIcon } from "@/shared/presentation/StitchIcon";
import { ThemeToggle } from "@/shared/presentation/ThemeToggle";
import { useNavigationDialogFocus } from "@/shared/presentation/hooks/useNavigationDialogFocus";

export type WorkspaceShellConfig = {
  active: WorkspaceSection;
  title: string;
  description: string;
};

type WorkspaceShellProps = WorkspaceShellConfig & {
  children: ReactNode;
  mobileNavigation?: ReactNode;
};

const WorkspaceShellHostContext = createContext<{
  register: (config: WorkspaceShellConfig) => void;
} | null>(null);

export function WorkspaceShellHost({
  pathname,
  children,
}: {
  pathname: string;
  children: ReactNode;
}) {
  const { t } = useUiLanguage();
  const account = useWorkspaceAccount();
  const registration = useWorkspaceShellRegistration(pathname);

  useEffect(() => {
    rememberLastOpenedProject(account.user.id, pathname);
  }, [account.user.id, pathname]);

  if (!usesPersistentWorkspaceShell(pathname)) return children;

  const fallback = workspaceShellFallback(
    pathname,
    account.user.role === "admin",
    t,
  );
  const config =
    registration.registered?.pathname === pathname
      ? registration.registered
      : fallback;

  return (
    <WorkspaceShellHostContext.Provider value={registration.context}>
      <WorkspaceShellFrame {...config}>{children}</WorkspaceShellFrame>
    </WorkspaceShellHostContext.Provider>
  );
}

export function WorkspaceShell({
  active,
  title,
  description,
  children,
}: WorkspaceShellProps) {
  const host = useContext(WorkspaceShellHostContext);

  useLayoutEffect(() => {
    host?.register({ active, title, description });
  }, [active, description, host, title]);

  if (host) return children;
  return (
    <WorkspaceShellFrame
      active={active}
      title={title}
      description={description}
    >
      {children}
    </WorkspaceShellFrame>
  );
}

function WorkspaceShellFrame({
  active,
  title,
  description,
  children,
}: WorkspaceShellProps) {
  const { t } = useUiLanguage();
  const account = useWorkspaceAccount();
  const isAdmin = account.user.role === "admin";
  const navigation = useWorkspaceShellNavigation();
  const dialogRef = useNavigationDialogFocus(navigation.presence.visible);

  return (
    <div
      className={`quiet-editorial-system xianxia-shell immortal-app-shell min-h-screen ${active === "home" ? "dashboard-workspace-shell" : ""}`}
    >
      <aside className="xianxia-sidebar !fixed inset-y-0 left-0 !z-50 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
        <div className="flex h-16 items-center gap-2.5 border-b border-sidebar-border px-4">
          <img
            src={novelOsMark}
            alt=""
            loading="eager"
            className="h-8 w-8 object-contain"
            width={32}
            height={32}
          />
          <div>
            <div className="text-[15px] font-semibold tracking-tight text-sidebar-foreground">
              NovelOS
            </div>
            <div className="text-[11px] text-primary/80">
              {t("Thư phòng sáng tác", "Writing studio")}
            </div>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
          <WorkspaceNavigationTree active={active} isAdmin={isAdmin} />
        </div>
      </aside>

      <header className="xianxia-workspace-header !fixed inset-x-0 top-0 !z-40 h-16 max-w-[100vw] overflow-hidden border-b px-3 sm:px-5 lg:left-64 lg:max-w-none lg:px-6">
        <div className="flex h-full min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={navigation.show}
            aria-label={t("Mở điều hướng", "Open navigation")}
            className="grid h-11 w-11 place-items-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
          >
            <StitchIcon name="menu" className="text-[22px]" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px] font-semibold tracking-[-0.01em] text-foreground">
              {title}
            </div>
            <div className="hidden truncate text-[11px] text-muted-foreground sm:block">
              {description}
            </div>
          </div>
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <div className="hidden sm:block"><ThemeToggle compact /></div>
            <div className="hidden sm:block"><LanguageSwitcher compact /></div>
            <span className="shrink-0 sm:hidden">
              <BuyMeACoffeeButton compact iconOnly className="!min-h-11 !min-w-11 !px-2" />
            </span>
            <span className="hidden shrink-0 sm:block">
              <BuyMeACoffeeButton compact className="!min-h-11 !px-3" />
            </span>
            <AppLink
              href="/settings/account"
              aria-label={t("Tài khoản", "Account")}
              className="grid h-11 w-11 place-items-center rounded-full border border-primary/30 bg-gradient-to-br from-primary/20 to-indigo-ink/20 text-primary transition-colors hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <StitchIcon name="account_circle" className="text-[20px]" />
            </AppLink>
            {account.hasSession ? (
              <button
                type="button"
                onClick={() => void account.signOut()}
                disabled={account.signingOut}
                aria-label={t("Đăng xuất", "Sign out")}
                className="hidden h-11 w-11 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive disabled:opacity-40 xl:grid"
              >
                <StitchIcon
                  name={account.signingOut ? "progress_activity" : "logout"}
                  className={`text-[20px] ${account.signingOut ? "animate-spin motion-reduce:animate-none" : ""}`}
                />
              </button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="relative z-0 min-w-0 px-3 pb-10 pt-20 sm:px-6 lg:pl-[17.5rem] lg:pr-8">
        <div className="mx-auto max-w-[92rem]">{children}</div>
      </main>

      {navigation.presence.mounted ? (
        <div
          className="!fixed inset-0 !z-[90] h-[100dvh] w-screen max-w-[100vw] overflow-hidden lg:hidden"
          aria-hidden={!navigation.presence.visible}
          inert={!navigation.presence.visible}
        >
          <button
            type="button"
            aria-label={t("Đóng điều hướng", "Close navigation")}
            onClick={navigation.hide}
            data-visible={navigation.presence.visible}
            className="novelos-overlay-backdrop absolute inset-0 bg-black/70"
          />
          <aside
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={t("Điều hướng NovelOS", "NovelOS navigation")}
            data-visible={navigation.presence.visible}
            className="novelos-drawer-left xianxia-sidebar absolute inset-y-0 left-0 flex h-full max-h-[100dvh] w-[min(88vw,20rem)] max-w-[100vw] min-w-0 flex-col overflow-hidden border-r border-sidebar-border"
          >
            <div className="flex min-h-16 shrink-0 items-center justify-between border-b border-sidebar-border px-4 pt-[env(safe-area-inset-top,0px)]">
              <div className="flex items-center gap-2.5">
                <img
                  src={novelOsMark}
                  alt=""
                  width={32}
                  height={32}
                  loading="eager"
                  className="h-8 w-8 object-contain"
                />
                <span className="font-semibold text-sidebar-foreground">
                  NovelOS
                </span>
              </div>
              <button
                type="button"
                onClick={navigation.hide}
                data-navigation-close
                aria-label={t("Đóng", "Close")}
                className="grid h-11 w-11 place-items-center rounded-lg border border-sidebar-border text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <StitchIcon name="close" className="text-[20px]" />
              </button>
            </div>
            <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] [-webkit-overflow-scrolling:touch]">
              <WorkspaceNavigationTree
                active={active}
                isAdmin={isAdmin}
                onNavigate={navigation.hide}
              />
              <div className="mt-5 flex flex-wrap gap-3 border-t border-sidebar-border pt-4"><ThemeToggle compact /><LanguageSwitcher compact /></div>
            </div>
          </aside>
        </div>
      ) : null}
    </div>
  );
}

function workspaceShellFallback(
  pathname: string,
  isAdmin: boolean,
  t: (vi: string, en: string) => string,
): WorkspaceShellConfig {
  if (pathname === "/admin" || pathname === "/admin/") {
    return {
      active: "admin-overview",
      title: t("Tổng quan quản trị", "Administration overview"),
      description: t("Theo dõi công việc vận hành NovelOS.", "Track NovelOS administrative work."),
    };
  }
  if (pathname === "/dashboard") {
    return {
      active: "home",
      title: t("Trang chủ", "Home"),
      description: t(
        "Tiếp tục viết và xử lý việc quan trọng nhất.",
        "Continue writing and handle the most important work.",
      ),
    };
  }
  if (pathname === "/ideas") {
    return {
      active: "ideas",
      title: t("Ý tưởng tác giả", "Author ideas"),
      description: t(
        "Ý tưởng riêng của bạn để khởi tạo dự án mới.",
        "Your private ideas for starting new projects.",
      ),
    };
  }
  if (pathname === "/guide") {
    return {
      active: "guide",
      title: t("Hướng dẫn quy trình", "Workflow guide"),
      description: t(
        "Bản đồ quy trình sáng tác từ ý tưởng đến lời văn.",
        "The story workflow from idea to prose.",
      ),
    };
  }
  if (pathname === "/workspace-sync") {
    return {
      active: "workspace-sync",
      title: t("Lưu trữ & đồng bộ", "Storage & sync"),
      description: t(
        "Quản lý ranh giới Local/Cloud và xử lý đồng bộ khi cần.",
        "Manage Local/Cloud storage boundaries and sync when needed.",
      ),
    };
  }
  if (pathname === "/projects" || pathname === "/projects/") {
    return {
      active: "projects",
      title: t("Dự án", "Projects"),
      description: t(
        "Mở Local project hoặc workspace Cloud mà tài khoản hiện tại có quyền truy cập.",
        "Open a Local project or Cloud workspace available to this account.",
      ),
    };
  }
  if (pathname.startsWith("/admin/settings/landing")) {
    return {
      active: "admin-landing",
      title: t("Cài đặt Landing", "Landing settings"),
      description: t("Cấu hình trang giới thiệu NovelOS.", "Manage the NovelOS landing page."),
    };
  }
  if (pathname.startsWith("/settings/admin-gpts")) {
    return {
      active: "admin-gpts",
      title: t("GPT quản trị", "Admin GPT"),
      description: t(
        "Quản lý khóa và bộ cấu hình cho trợ lý GPT quản trị NovelOS.",
        "Manage credentials and setup artifacts for the NovelOS admin GPT assistant.",
      ),
    };
  }
  if (pathname.startsWith("/settings/github-mcp")) {
    return {
      active: "github-mcp",
      title: "GitHub MCP",
      description: t(
        "Kết nối GitHub theo tài khoản tác giả và đồng bộ project có chủ đích.",
        "Connect GitHub per author account and explicitly sync projects.",
      ),
    };
  }
  if (pathname.startsWith("/settings/notion-sync")) {
    return {
      active: "notion-mcp",
      title: "Notion",
      description: t(
        "Kết nối Notion theo tài khoản tác giả và đồng bộ với Cloud project.",
        "Connect Notion per author account and sync with Cloud projects.",
      ),
    };
  }
  if (pathname.startsWith("/settings/")) {
    return {
      active: "settings",
      title: t("Tài khoản", "Account"),
      description: t(
        "Hồ sơ, phiên đăng nhập và quyền truy cập.",
        "Profile, session, and access settings.",
      ),
    };
  }
  if (pathname.startsWith("/admin/analytics")) {
    return {
      active: "analytics",
      title: t("Phân tích sản phẩm", "Product analytics"),
      description: t(
        "Theo dõi sức khỏe và mức sử dụng NovelOS.",
        "Monitor NovelOS product health and usage.",
      ),
    };
  }
  if (pathname.startsWith("/admin/docs")) {
    return {
      active: "admin-docs",
      title: t("Tài liệu nội bộ", "Internal docs"),
      description: t(
        "Tài liệu kiến trúc và quy trình dành cho quản trị viên.",
        "Architecture and workflow documents for administrators.",
      ),
    };
  }
  if (pathname.startsWith("/admin/users")) {
    return {
      active: "admin-users",
      title: t("Người dùng & quyền", "People & access"),
      description: t(
        "Quản lý yêu cầu quyền tác giả và vai trò tài khoản.",
        "Manage author access requests and account roles.",
      ),
    };
  }
  if (pathname.startsWith("/admin/skills")) {
    return {
      active: isAdmin ? "admin-skills" : "skills",
      title: t("Tài nguyên sáng tác", "Creative resources"),
      description: t(
        "Quản lý kỹ năng và tài nguyên sáng tác dùng chung.",
        "Manage shared creative skills and resources.",
      ),
    };
  }
  return {
    active: "admin",
    title: t("Trung tâm quản trị", "Admin center"),
    description: t("Quản lý vận hành NovelOS.", "Manage NovelOS operations."),
  };
}
