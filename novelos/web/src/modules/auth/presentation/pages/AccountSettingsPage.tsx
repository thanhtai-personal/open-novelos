import {
  Cloud,
  HardDrive,
  LogOut,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useState } from "react";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { AccountProfileEditor } from "@/modules/auth/presentation/components/AccountProfileEditor";
import { AccountBoundaryCard } from "@/modules/auth/presentation/components/AccountBoundaryCard";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { AuthorChatGptAppPanel } from "@/modules/auth/presentation/components/AuthorChatGptAppPanel";
import { SecondaryInfoButton, SecondaryInfoDrawer } from "@/shared/presentation/SecondaryInfoDrawer";

export function AccountSettingsPage() {
  const account = useWorkspaceAccount();
  const { t } = useUiLanguage();
  // Broken avatar URL: fall back to the placeholder icon (tracked by URL
  // so a changed avatar is retried) instead of a broken-image frame.
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const avatarUrl = account.user?.avatarUrl ?? null;
  const showAvatar = Boolean(avatarUrl) && avatarUrl !== failedAvatarUrl;
  const identity =
    account.user?.displayName ||
    account.user?.email ||
    t("Tài khoản NovelOS", "NovelOS account");
  return (
    <WorkspaceShell
      active="settings"
      title={t("Tài khoản", "Account")}
      description={t(
        "Hồ sơ, phiên đăng nhập và lối vào cài đặt theo project.",
        "Profile, session, and project-specific settings entry points.",
      )}
    >
      <div className="grid max-w-6xl gap-4">
        <EditorialPageHeader
          eyebrow={t("Hồ sơ · Quyền truy cập", "Profile · Access")}
          title={t("Tài khoản & quyền tác giả", "Account & author authority")}
          description={t(
            "Quản lý danh tính Cloud và đường vào các khu vực quản trị. Cấu hình của từng truyện vẫn nằm trong project tương ứng.",
            "Manage Cloud identity and administrative entry points. Story-specific configuration remains inside each project.",
          )}
        />

        <section className="account-cinematic-card">
          <div className="account-cinematic-card__portrait overflow-hidden">
            {showAvatar ? (
              <img
                src={avatarUrl ?? undefined}
                alt=""
                loading="lazy"
                onError={() => setFailedAvatarUrl(avatarUrl)}
                className="block h-full w-full object-cover"
              />
            ) : (
              <UserRound className="h-7 w-7" />
            )}
          </div>
          <div className="min-w-0">
            <div className="editorial-section-label">
              {t("Danh tính hiện tại", "Current identity")}
            </div>
            <h2 className="xianxia-literary mt-1 truncate text-2xl text-foreground">
              {identity}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {account.user
                ? `${account.user.email ?? account.user.id} · ${account.user.role}`
                : t(
                    "Chưa có phiên Cloud đang hoạt động.",
                    "No active Cloud session.",
                  )}
            </p>
          </div>
          <div className="account-cinematic-card__status">
            <span
              className={`h-2 w-2 rounded-full ${account.hasSession ? "bg-jade" : "bg-muted-foreground"}`}
            />
            <span>
              {account.hasSession
                ? t("Đã xác thực với đám mây", "Cloud authenticated")
                : t("Chưa đăng nhập đám mây", "Cloud signed out")}
            </span>
          </div>
        </section>

        <AccountProfileEditor account={account} />

        <div className="flex flex-wrap gap-2">
          <SecondaryInfoButton label={t("Kết nối ChatGPT & ranh giới Local/Cloud", "ChatGPT connection & Local/Cloud boundary")} onClick={() => setMoreOpen(true)} />
        </div>
        <SecondaryInfoDrawer
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          title={t("Kết nối ChatGPT & ranh giới Local/Cloud", "ChatGPT connection & Local/Cloud boundary")}
          wide
        >
          <div className="grid gap-4">
        {account.hasSession ? <AuthorChatGptAppPanel /> : null}

        <section className="grid gap-4 md:grid-cols-2">
          <AccountBoundaryCard
            icon={<HardDrive className="h-5 w-5" />}
            eyebrow="Local"
            title={t(
              "Không phụ thuộc tài khoản Cloud",
              "Independent from Cloud identity",
            )}
            description={t(
              "Local workspace tiếp tục hoạt động bằng dữ liệu trên máy. Đăng nhập hoặc đăng xuất Cloud không biến Local thành cache.",
              "Local workspaces continue from device data. Signing in or out of Cloud never turns Local into a cache.",
            )}
            tone="jade"
          />
          <AccountBoundaryCard
            icon={<Cloud className="h-5 w-5" />}
            eyebrow="Cloud"
            title={t(
              "Phiên truy cập riêng",
              "Independent authenticated session",
            )}
            description={t(
              "Cloud project chỉ dùng quyền của tài khoản hiện tại. Sync với Local là thao tác riêng và luôn có chủ đích.",
              "Cloud projects use the current account's permissions. Sync with Local is a separate, explicit action.",
            )}
            tone="indigo"
          />
        </section>

          </div>
        </SecondaryInfoDrawer>

        <section className="account-actions-panel">
          <div>
            <div className="editorial-section-label">
              {t("Lối vào", "Entrypoints")}
            </div>
            <h2 className="mt-2 text-lg font-semibold text-foreground">
              {t("Tiếp tục quản lý NovelOS", "Continue managing NovelOS")}
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
              {t(
                "AI, writing, publishing, storage và nguồn dữ liệu ưu tiên đều nằm trong từng project để không trộn cấu hình giữa các thế giới truyện.",
                "AI, writing, publishing, storage, and preferred data source settings live inside each project so configuration never mixes across story worlds.",
              )}
            </p>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <AppLink
              href="/projects"
              className="xianxia-primary-action inline-flex h-10 items-center px-4 text-sm font-semibold"
            >
              {t("Chọn dự án", "Choose project")}
            </AppLink>
            {account.user?.role === "admin" ? (
              <>
                <AppLink
                  href="/admin"
                  className="xianxia-toolbar-control inline-flex h-10 items-center gap-2 px-4 text-sm"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {t("Trung tâm quản trị", "Administration center")}
                </AppLink>
              </>
            ) : null}
            {account.hasSession ? (
              <button
                type="button"
                onClick={() => void account.signOut()}
                disabled={account.signingOut}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-destructive/30 px-4 text-sm text-destructive hover:bg-destructive/10 disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" />
                {t("Đăng xuất", "Sign out")}
              </button>
            ) : null}
          </div>
        </section>

      </div>
    </WorkspaceShell>
  );
}
