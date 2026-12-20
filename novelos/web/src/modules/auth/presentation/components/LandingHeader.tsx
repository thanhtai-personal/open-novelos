import { ChevronDown, LogOut, Menu } from "lucide-react";
import novelOsMark from "@/assets/brand/novelos-mark-128.png";
import type { HomeAuthController } from "@/modules/auth/presentation/hooks/useHomeAuth";
import { LanguageSwitcher } from "@/shared/i18n/LanguageSwitcher";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";

const LANDING_SECTIONS = [
  { href: "#idea-to-world", vi: "NovelOS là gì", en: "What it is" },
  { href: "#origin-story", vi: "Câu chuyện", en: "Our story" },
  { href: "#world-model", vi: "Giá trị", en: "Outcomes" },
  { href: "#sovereignty", vi: "Quyền tác giả", en: "Author control" },
  { href: "#migration-reconstruction", vi: "Tác phẩm đã có", en: "Existing work" },
  { href: "#media-platform", vi: "Tầm nhìn", en: "Vision" },
  { href: "#novelos-gpt-plugin", vi: "GPT Plugin", en: "GPT Plugin" },
] as const;

export function LandingHeader({ auth }: { auth: HomeAuthController }) {
  const { t, translate } = useUiLanguage();
  const signedIn = auth.view === "authenticated" && auth.user;

  return (
    <header className="landing-header">
      <div className="landing-header__inner">
        <AppLink
          href="/"
          className="landing-header__brand"
          aria-label={t("Trang chủ NovelOS", "NovelOS home")}
        >
          <img
            src={novelOsMark}
            alt=""
            width="128"
            height="128"
            loading="eager"
            decoding="async"
            className="landing-header__mark"
          />
          <span className="landing-brand-wordmark">
            Novel<span>OS</span>
          </span>
          <span className="landing-header__universe">
            {t("Ý TƯỞNG → THẾ GIỚI → TIỂU THUYẾT", "IDEA TO NOVEL ENGINE")}
          </span>
        </AppLink>

        <nav
          className="landing-nav min-w-0 items-center whitespace-nowrap text-slate-400"
          aria-label={t("Điều hướng trang giới thiệu", "Landing page navigation")}
        >
          {LANDING_SECTIONS.map((section) => (
            <a key={section.href} href={section.href} className="hover:text-white">
              {t(section.vi, section.en)}
            </a>
          ))}
        </nav>

        <div className="landing-header__tools">
          <details className="landing-section-menu landing-profile-menu relative">
            <summary
              className="grid h-9 w-9 list-none cursor-pointer place-items-center rounded-md border border-white/10 text-slate-400 transition-colors hover:border-white/20 hover:bg-white/[.04] hover:text-white"
              aria-label={t("Mở điều hướng trang", "Open page navigation")}
            >
              <Menu className="h-4 w-4" />
            </summary>
            <div className="absolute right-0 top-[calc(100%+.6rem)] z-30 w-56 rounded-md border border-white/10 bg-card p-2">
              {LANDING_SECTIONS.map((section) => (
                <a key={section.href} href={section.href} className="landing-menu-item">
                  {t(section.vi, section.en)}
                </a>
              ))}
            </div>
          </details>
          <LanguageSwitcher compact />
          {signedIn ? (
            <>
              <details className="landing-profile-menu relative hidden sm:block">
                <summary className="flex min-w-0 list-none items-center gap-2 rounded-md border border-white/10 px-3 py-2 text-left hover:border-white/20 hover:bg-white/[.04]">
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-amber-300/10 text-xs font-semibold text-amber-100">
                    {(auth.user!.displayName || auth.user!.email || "N")
                      .slice(0, 1)
                      .toUpperCase()}
                  </span>
                  <span className="grid min-w-0 max-w-32 leading-tight">
                    <span className="truncate text-xs text-slate-300">
                      {auth.user!.displayName || auth.user!.email}
                    </span>
                    <span className="mt-0.5 text-[9px] uppercase tracking-[.14em] text-slate-600">
                      {auth.user!.role}
                    </span>
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                </summary>
                <div className="absolute right-0 top-[calc(100%+.6rem)] z-30 w-52 rounded-md border border-white/10 bg-card p-2">
                  <AppLink href="/projects" className="landing-menu-item">
                    {translate("common.projects")}
                  </AppLink>
                  <AppLink href="/settings/account" className="landing-menu-item">
                    {translate("common.account")}
                  </AppLink>
                  <button
                    type="button"
                    className="landing-menu-item w-full text-left text-red-200"
                    onClick={() => void auth.actions.signOut()}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {translate("common.signOut")}
                  </button>
                </div>
              </details>
              <button
                type="button"
                className="landing-button landing-button--primary shrink-0 whitespace-nowrap"
                onClick={auth.actions.openProjects}
              >
                <span className="landing-header-auth-label-full">
                  {translate("landing.openNovelOs")}
                </span>
                <span className="landing-header-auth-label-compact">
                  {t("Mở", "Open app")}
                </span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="landing-header__login"
                onClick={auth.actions.openSignIn}
              >
                {t("Đăng nhập", "Sign in")}
              </button>
              <button
                type="button"
                className="landing-button landing-button--primary shrink-0 whitespace-nowrap"
                onClick={auth.actions.openSignIn}
              >
                <span className="landing-header-auth-label-full">
                  {t("Bắt đầu bằng ý tưởng", "Start with an idea")}
                </span>
                <span className="landing-header-auth-label-compact">
                  {t("Bắt đầu", "Get started")}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
