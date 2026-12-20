import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import novelOsMark from "@/assets/brand/novelos-mark-128.png";
import { LanguageSwitcher } from "@/shared/i18n/LanguageSwitcher";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { ThemeToggle } from "@/shared/presentation/ThemeToggle";

export function PublicReaderShell({ children }: { children: ReactNode }) {
  const { t } = useUiLanguage();
  return (
    <div className="public-reader min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/95 backdrop-blur-md">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-2 sm:flex-nowrap sm:px-6 sm:py-0 lg:px-8">
          <Link to="/" className="order-1 flex shrink-0 items-center gap-3">
            <img src={novelOsMark} alt="NovelOS" loading="eager" className="h-8 w-8 rounded-sm" />
            <div>
              <div className="font-serif text-base font-semibold tracking-[0.12em] text-foreground">NovelOS</div>
              <div className="hidden text-[9px] tracking-[0.08em] text-muted-foreground sm:block">{t("THƯ VIỆN THẾ GIỚI SỐNG", "LIVING WORLDS LIBRARY")}</div>
            </div>
          </Link>
          <div className="contents sm:order-2 sm:ml-auto sm:flex sm:w-fit sm:items-center sm:gap-5">
            <nav className="order-3 flex basis-full items-center gap-5 border-t border-border/60 pt-2 text-xs font-medium tracking-wide text-muted-foreground sm:order-none sm:basis-auto sm:border-0 sm:pt-0">
              <Link to="/stories" className="transition-colors hover:text-amber-ink">{t("Danh sách truyện", "Stories")}</Link>
              <Link to="/" className="transition-colors hover:text-foreground">{t("Thư phòng NovelOS", "NovelOS Studio")}</Link>
            </nav>
            <div className="order-2 ml-auto flex items-center gap-2 sm:order-none sm:ml-0">
              <ThemeToggle compact />
              <LanguageSwitcher compact />
            </div>
          </div>
        </div>
      </header>
      {children}
      <footer className="border-t border-border/70 bg-card py-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 text-[11px] text-muted-foreground sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="font-serif text-sm font-semibold tracking-wider text-foreground">NovelOS</span>
            <span>{t("Đọc những thế giới được chính tác giả mở ra.", "Read worlds their authors have chosen to share.")}</span>
          </div>
          <nav aria-label={t("Liên kết thông tin", "Information links")} className="flex flex-wrap gap-x-5 gap-y-3">
            <Link to="/rules" className="transition-colors hover:text-foreground">{t("Quy tắc sáng tác", "Writing rules")}</Link>
            <Link to="/terms" className="transition-colors hover:text-foreground">{t("Điều khoản sử dụng", "Terms of use")}</Link>
            <Link to="/privacy" className="transition-colors hover:text-foreground">{t("Quyền riêng tư", "Privacy")}</Link>
            <Link to="/support" className="transition-colors hover:text-foreground">{t("Hỗ trợ", "Support")}</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
