import { AlertCircle, Clock3 } from "lucide-react";
import { useOAuthCallback } from "@/modules/auth/presentation/hooks/useOAuthCallback";
import { LanguageSwitcher } from "@/shared/i18n/LanguageSwitcher";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { LoadingScreen } from "@/shared/presentation/LoadingScreen";
import { ThemeToggle } from "@/shared/presentation/ThemeToggle";

export function OAuthCallbackPage() {
  const { error } = useOAuthCallback();
  const { t } = useUiLanguage();
  const authorRequestPending = error === "AUTHOR_ACCESS_REQUIRED";
  const networkFailure = error === "NETWORK_ERROR";
  if (!error) {
    return (
      <>
        <LoadingScreen />
        <div className="fixed right-4 top-3 z-[110] flex items-center gap-2 sm:right-8 sm:top-4">
          <ThemeToggle compact />
          <LanguageSwitcher compact />
        </div>
      </>
    );
  }

  const title = authorRequestPending
    ? t("Đã gửi yêu cầu quyền tác giả", "Author access requested")
    : networkFailure
      ? t("Không thể kết nối NovelOS Server", "Could not reach NovelOS Server")
      : t("Không thể hoàn tất đăng nhập", "Could not complete sign in");
  const description = authorRequestPending
    ? t(
        "Tài khoản reader chưa được vào Studio. Quản trị viên cần duyệt tài khoản thành editor.",
        "This reader account cannot enter Studio until an administrator promotes it to editor.",
      )
    : networkFailure
      ? t(
          "Google đã xác thực, nhưng NovelOS Server không phản hồi hoặc đang chặn CORS. Hãy kiểm tra API và cấu hình origin trước khi thử lại.",
          "Google sign-in completed, but NovelOS Server did not respond or blocked CORS. Check the API and origin configuration before trying again.",
        )
      : t(
          "Liên kết Google đã hết hạn hoặc không hợp lệ. Hãy quay lại và thử lại.",
          "The Google sign-in link expired or is invalid. Return and try again.",
        );

  return (
    <main className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="border-b border-border px-4 py-3 sm:px-8">
        <div className="flex items-center justify-between gap-3">
          <span className="font-serif text-lg font-semibold">NovelOS</span>
          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <LanguageSwitcher compact />
          </div>
        </div>
      </header>
      <div className="grid flex-1 place-items-center px-5 py-10 max-sm:place-items-start sm:py-14">
        <section className="mx-auto w-full max-w-lg text-center">
          <span className={`mx-auto grid h-12 w-12 place-items-center rounded-md border bg-card ${authorRequestPending ? "border-amber/30 text-amber-ink" : "border-destructive/30 text-destructive"}`} aria-hidden="true">
            {authorRequestPending ? <Clock3 className="h-5 w-5" /> : <AlertCircle className="h-5 w-5" />}
          </span>
          <p className="editorial-section-label mt-6">{t("Xác thực tác giả", "Author sign-in")}</p>
          <h1 className="mt-3 font-serif text-2xl font-semibold leading-tight sm:text-3xl">{title}</h1>
          <p className="mx-auto mt-4 max-w-[48ch] text-sm leading-7 text-muted-foreground">{description}</p>
          <AppLink
            href="/#auth"
            className="mt-8 inline-flex min-h-11 w-full max-w-sm items-center justify-center rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            {t("Về màn hình đăng nhập", "Back to sign in")}
          </AppLink>
        </section>
      </div>
    </main>
  );
}
