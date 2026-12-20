import { useState, type FormEvent } from "react";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { authService } from "@/modules/auth/services/auth.service";
import { useOAuthConsent } from "@/modules/auth/presentation/hooks/useOAuthConsent";
import { LanguageSwitcher } from "@/shared/i18n/LanguageSwitcher";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { StitchIcon } from "@/shared/presentation/StitchIcon";
import { ThemeToggle } from "@/shared/presentation/ThemeToggle";

export function OAuthConsentPage() {
  const { t } = useUiLanguage();
  const consent = useOAuthConsent();
  const { authorizationId, details, signedIn, busy, error } = consent;
  const [reviewerMode, setReviewerMode] = useState(false);
  const [reviewerName, setReviewerName] = useState("");
  const [reviewerPassword, setReviewerPassword] = useState("");
  const [reviewerBusy, setReviewerBusy] = useState(false);
  const [reviewerError, setReviewerError] = useState("");
  async function signInReviewer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!authorizationId || reviewerBusy) return;
    setReviewerBusy(true);
    setReviewerError("");
    try {
      await authService.signInWithPassword(reviewerName.trim(), reviewerPassword);
      setReviewerPassword("");
      // Resume the EXACT pending authorization after login. Never auto-approve it.
      window.location.assign(window.location.pathname + window.location.search);
    } catch (cause) {
      const code = (cause as { code?: string } | null)?.code;
      setReviewerError(
        code === "AUTH_RATE_LIMITED"
          ? t("Đăng nhập quá nhiều lần. Vui lòng thử lại sau.", "Too many sign-in attempts. Please try again later.")
          : code === "NETWORK_ERROR"
            ? t("Không kết nối được máy chủ NovelOS. Vui lòng thử lại sau.", "Could not reach the NovelOS server. Please try again later.")
            : t("Thông tin tài khoản kiểm thử không hợp lệ.", "Invalid reviewer credentials."),
      );
      setReviewerBusy(false);
    }
  }


  return (
    <main className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="border-b border-border px-4 py-3 sm:px-6">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
          <span className="font-serif text-lg font-semibold">NovelOS</span>
          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <LanguageSwitcher compact />
          </div>
        </div>
      </header>
      <div className="grid flex-1 place-items-center px-4 py-8 max-sm:place-items-start sm:px-6 sm:py-12">
        <section className="w-full max-w-xl rounded-lg border border-border bg-panel p-5 max-sm:border-0 max-sm:bg-transparent max-sm:p-0 sm:p-8" aria-busy={busy}>
          <div className="flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-md border border-jade/25 bg-jade/10">
              <StitchIcon name="link" className="text-lg text-jade" />
            </span>
            <span className="editorial-section-label text-jade">NovelOS MCP</span>
          </div>
          <h1 className="mt-4 font-serif text-2xl font-semibold leading-tight sm:text-[28px]">
            {t("Kết nối tài khoản tác giả", "Connect your author account")}
          </h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            {t(
              "Cho phép client MCP truy cập project thuộc tài khoản của bạn. OAuth không tự cấp quyền duyệt; Trợ lý AI phải xin xác nhận riêng theo phiên. Không cấp quyền từ chối hay công khai chương.",
              "Allow the MCP client to access projects available to your account. OAuth does not grant approval by itself; the AI assistant must request a separate session-specific confirmation. It does not grant rejection or chapter publication authority.",
            )}
          </p>

          <div className="mt-6 grid gap-5">
            {!authorizationId ? (
              <p className="text-sm text-destructive">
                {t(
                  "Thiếu authorization_id trong yêu cầu kết nối.",
                  "The connection request is missing authorization_id.",
                )}
              </p>
            ) : signedIn === false ? (
              <div className="grid gap-3">
                <button
                  className="xianxia-primary-action inline-flex h-11 items-center justify-center px-5 text-sm font-semibold"
                  type="button" onClick={() => void consent.signIn()}
                >
                  {t("Đăng nhập NovelOS bằng Google", "Sign in with Google")}
                </button>
                <button type="button" aria-expanded={reviewerMode}
                  className="text-left text-xs text-muted-foreground underline"
                  onClick={() => setReviewerMode((current) => !current)}>
                  {t("Đăng nhập tài khoản kiểm thử plugin", "Plugin reviewer test account")}
                </button>
                {reviewerMode ? (
                  <form onSubmit={(event) => void signInReviewer(event)}
                    className="grid gap-3 rounded-md border border-border p-4">
                    <label className="grid gap-1 text-sm">
                      {t("Tên tài khoản kiểm thử", "Reviewer username")}
                      <input required autoComplete="username" maxLength={254}
                        value={reviewerName} onChange={(event) => setReviewerName(event.target.value)}
                        className="min-h-10 rounded-md border border-input bg-background px-3" />
                    </label>
                    <label className="grid gap-1 text-sm">
                      {t("Mật khẩu", "Password")}
                      <input required type="password" autoComplete="current-password"
                        value={reviewerPassword} onChange={(event) => setReviewerPassword(event.target.value)}
                        className="min-h-10 rounded-md border border-input bg-background px-3" />
                    </label>
                    <button type="submit" disabled={reviewerBusy}
                      className="min-h-10 rounded-md border border-border px-3 text-sm disabled:opacity-50">
                      {reviewerBusy ? t("Đang xác thực…", "Signing in…") : t("Đăng nhập kiểm thử", "Reviewer sign in")}
                    </button>
                    {reviewerError ? <p role="alert" className="text-sm text-destructive">{reviewerError}</p> : null}
                  </form>
                ) : null}
              </div>
            ) : details ? (
              <>
                <dl className="divide-y divide-border rounded-md border border-border bg-background/40 px-4 text-sm">
                  <div className="grid min-w-0 gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
                    <dt className="text-xs text-muted-foreground">{t("Ứng dụng yêu cầu", "Requesting app")}</dt>
                    <dd className="min-w-0 break-words font-medium sm:text-right">{details.client.name}</dd>
                  </div>
                  <div className="grid min-w-0 gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
                    <dt className="text-xs text-muted-foreground">
                      {t("URI của ứng dụng", "Client URI")}
                    </dt>
                    <dd className="min-w-0 break-all sm:text-right">
                      <a className="text-jade underline-offset-4 hover:underline" href={details.client.uri} rel="noreferrer" target="_blank">{details.client.uri}</a>
                    </dd>
                  </div>
                  <div className="grid min-w-0 gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
                    <dt className="text-xs text-muted-foreground">{t("Tài khoản tác giả", "Author account")}</dt>
                    <dd className="min-w-0 break-all sm:text-right">{details.user.email}</dd>
                  </div>
                  <div className="grid min-w-0 gap-1 py-3 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
                    <dt className="text-xs text-muted-foreground">{t("Đích chuyển hướng", "Redirect destination")}</dt>
                    <dd className="min-w-0 break-all font-mono text-xs sm:text-right">{details.redirect_uri}</dd>
                  </div>
                </dl>
                <div>
                  <h2 className="editorial-section-label">{t("Quyền được yêu cầu", "Requested permissions")}</h2>
                  <ul className="mt-2 flex flex-wrap gap-2 rounded-md border border-border bg-background/30 p-3" aria-label={t("Quyền OAuth", "OAuth scopes")}>
                    {details.scope.split(/\s+/u).filter(Boolean).map((scope) => (
                      <li key={scope} className="max-w-full break-all rounded border border-border bg-card px-2 py-1 font-mono text-xs text-foreground">{scope}</li>
                    ))}
                  </ul>
                </div>
                <p className="flex gap-3 rounded-md border border-amber/30 bg-amber/5 p-3 text-xs leading-5 text-amber-ink">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  {t(
                    "Chỉ cho phép nếu bạn nhận ra ứng dụng và đích chuyển hướng ở trên. Bạn có thể thu hồi quyền trong Cài đặt tài khoản.",
                    "Only allow access if you recognize the app and redirect destination above. You can revoke access from Account settings.",
                  )}
                </p>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <button
                    className="xianxia-toolbar-control min-h-11 px-4 text-sm"
                    disabled={busy}
                    onClick={() => void consent.decide("deny")}
                    type="button"
                  >
                    {t("Từ chối kết nối", "Deny connection")}
                  </button>
                  <button
                    className="xianxia-primary-action inline-flex min-h-11 items-center justify-center gap-2 px-4 text-sm font-semibold"
                    disabled={busy}
                    onClick={() => void consent.decide("approve")}
                    type="button"
                  >
                    {busy
                      ? t("Đang xử lý…", "Working…")
                      : t("Cho phép kết nối", "Allow connection")}
                    {!busy && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {t(
                  "Đang kiểm tra yêu cầu kết nối…",
                  "Checking the connection request…",
                )}
              </p>
            )}
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          </div>
        </section>
      </div>
    </main>
  );
}
