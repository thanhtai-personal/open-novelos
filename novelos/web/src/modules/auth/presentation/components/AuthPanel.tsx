import { ArrowRight, CheckCircle2, LockKeyhole } from "lucide-react";
import { useState } from "react";
import type { HomeAuthController } from "@/modules/auth/presentation/hooks/useHomeAuth";
import {
  UserAvatar,
  authErrorMessage,
} from "@/modules/auth/presentation/components/AuthPanelParts";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { InlineNotice } from "@/shared/presentation/InlineNotice";

export function AuthPanel({ auth }: { auth: HomeAuthController }) {
  const { t } = useUiLanguage();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  if (auth.view === "checking") {
    return (
      <section
        id="auth"
        className="landing-auth-card"
        aria-label={t("Đang kiểm tra phiên", "Checking session")}
      >
        <div className="landing-skeleton h-3 w-24" />
        <div className="landing-skeleton mt-5 h-8 w-3/5" />
        <div className="landing-skeleton mt-3 h-4 w-4/5" />
        <div className="landing-skeleton mt-8 h-11 w-full" />
        <div className="landing-skeleton mt-3 h-11 w-full" />
      </section>
    );
  }

  if (auth.view === "authenticated" && auth.user) {
    const name =
      auth.user.displayName || auth.user.email || t("Tác giả", "Author");
    return (
      <section
        id="auth"
        className="landing-auth-card landing-auth-card--signed"
      >
        <div className="landing-kicker">
          <CheckCircle2 className="h-3.5 w-3.5" />{" "}
          {t("Phiên làm việc sẵn sàng", "Workspace session ready")}
        </div>
        <div className="mt-7 flex items-center gap-4">
          <UserAvatar name={name} image={auth.user.avatarUrl} />
          <div className="min-w-0">
            <div className="truncate text-lg font-semibold text-white">
              {name}
            </div>
            <div className="truncate text-sm text-slate-400">
              {auth.user.email}
            </div>
          </div>
        </div>
        <p className="mt-7 text-sm leading-6 text-slate-400">
          {t(
            "Canon, bản thảo và quyền truy cập project của bạn đang chờ ở workspace.",
            "Your canon, manuscripts, and permitted projects are waiting in the workspace.",
          )}
        </p>
        <ActionButton
          variant="success"
          className="mt-6 w-full"
          icon={<ArrowRight className="h-4 w-4" />}
          onClick={auth.actions.openProjects}
        >
          {t("Tiếp tục vào NovelOS", "Continue to NovelOS")}
        </ActionButton>
      </section>
    );
  }

  return (
    <section id="auth" className="landing-auth-card">
      <div className="landing-kicker">
        <LockKeyhole className="h-3.5 w-3.5" />{" "}
        {t("Lối vào không gian làm việc", "Workspace entry")}
      </div>
      <h2 className="mt-5 text-2xl font-semibold tracking-[-0.025em] text-white">
        {t("Đăng nhập NovelOS", "Sign in to NovelOS")}
      </h2>
      <p className="mt-2 text-sm leading-6 text-slate-400">
        {t(
          "Đăng nhập bằng tên đăng nhập và mật khẩu, hoặc dùng Google.",
          "Sign in with your username and password, or use Google.",
        )}
      </p>

      <InlineNotice
        show={Boolean(auth.error)}
        tone="error"
        visibleClassName="mt-5"
        className="p-3 text-sm"
      >
        {auth.error ? authErrorMessage(auth.error, t) : ""}
      </InlineNotice>
      <form
        className="mt-6 grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void auth.actions.signInWithPassword(username, password).then((signedIn) => {
            if (signedIn) setPassword("");
          });
        }}
      >
        <label className="grid gap-1 text-xs font-medium text-slate-300">
          {t("Tên đăng nhập (3–32 ký tự)", "Username (3–32 characters)")}
          <input
            required minLength={3} maxLength={32}
            autoComplete="username" spellCheck={false}
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            className="min-h-10 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jade"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium text-slate-300">
          {t("Mật khẩu (ít nhất 8 ký tự)", "Password (at least 8 characters)")}
          <input
            required minLength={8} type="password" autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="min-h-10 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jade"
          />
        </label>
        <ActionButton
          type="submit"
          variant="success"
          loading={auth.busy === "password"}
          disabled={Boolean(auth.busy)}
          className="mt-1 w-full"
        >
          {t("Đăng nhập", "Sign in")}
        </ActionButton>
        <ActionButton
          variant="secondary"
          loading={auth.busy === "google"}
          disabled={Boolean(auth.busy)}
          className="w-full"
          icon={
            <span className="grid h-5 w-5 place-items-center rounded-full bg-white text-xs font-bold text-slate-950">
              G
            </span>
          }
          onClick={() => void auth.actions.continueWithGoogle()}
        >
          {t("Đăng nhập với Google", "Sign in with Google")}
        </ActionButton>
      </form>
    </section>
  );
}
