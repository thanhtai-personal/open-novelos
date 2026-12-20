import { AlertCircle, Loader2, LockKeyhole, Send } from "lucide-react";
import { observer } from "mobx-react-lite";
import type { ReactNode } from "react";
import { AuthorProfileOnboarding } from "@/modules/auth/presentation/components/AuthorProfileOnboarding";
import { useStudioAccessGate } from "@/modules/auth/presentation/hooks/useStudioAccessGate";
import {
  canAccessStudioPath,
  canRenderWithoutStudioAccountContext,
} from "@/modules/auth/domain/studio-access-policy.mjs";
import { createSignInHref } from "@/modules/auth/domain/auth-session-policy.mjs";
import { StudioAccountContext } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { LoadingScreen } from "@/shared/presentation/LoadingScreen";

export const StudioAccessGate = observer(function StudioAccessGate({
  pathname,
  returnTo,
  children,
}: {
  pathname: string;
  returnTo: string;
  children: ReactNode;
}) {
  const { t } = useUiLanguage();
  const {
    authorRequestError,
    authorRequestState,
    protectedRoute,
    requestAuthorAccess,
    signOut,
    signingOut,
    state,
    updateProfile,
    uploadProfileImage,
  } = useStudioAccessGate(pathname);

  if (canRenderWithoutStudioAccountContext(pathname, state.status)) {
    return children;
  }
  if (state.status === "authorized") {
    if (protectedRoute && !canAccessStudioPath(pathname, state.user.role)) {
      return (
        <main className="grid min-h-screen place-items-center bg-background p-6 text-center">
          <section className="xianxia-panel w-full max-w-lg p-7">
            <LockKeyhole className="mx-auto h-8 w-8 text-amber-200" />
            <h1 className="mt-5 text-xl font-semibold text-foreground">{t("Chỉ quản trị viên", "Administrators only")}</h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{t("Trang này chỉ dành cho quản trị viên.", "This page is available to administrators only.")}</p>
            <AppLink href="/dashboard" className="mt-6 inline-flex min-h-10 items-center rounded-md border border-border px-4 text-sm text-foreground hover:bg-accent">{t("Về trang chủ", "Back to home")}</AppLink>
          </section>
        </main>
      );
    }
    const needsOnboarding =
      !state.user.displayName?.trim() || !state.user.avatarUrl;
    if (protectedRoute && needsOnboarding) {
      return (
        <AuthorProfileOnboarding
          user={state.user}
          updateProfile={updateProfile}
          uploadProfileImage={uploadProfileImage}
        />
      );
    }

    return (
      <StudioAccountContext.Provider
        value={{
          user: state.user,
          hasSession: true,
          signingOut,
          signOut,
          updateProfile,
          uploadProfileImage,
        }}
      >
        {children}
      </StudioAccountContext.Provider>
    );
  }

  if (state.status === "checking") {
    return <LoadingScreen />;
  }

  const authorAccessRequired =
    state.status === "denied" && state.error === "AUTHOR_ACCESS_REQUIRED";
  const requestSent = authorRequestState === "sent";

  return (
    <main className="grid min-h-screen place-items-center bg-background p-6 text-center">
      <section className="xianxia-panel w-full max-w-lg p-7">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-amber-200/20 bg-amber-200/10 text-amber-200">
          {authorAccessRequired ? (
            <AlertCircle className="h-5 w-5" />
          ) : (
            <LockKeyhole className="h-5 w-5" />
          )}
        </span>
        <h1 className="mt-5 text-xl font-semibold text-foreground">
          {authorAccessRequired
            ? requestSent
              ? t("Đã gửi yêu cầu quyền tác giả", "Author access requested")
              : t("Cần quyền tác giả", "Author access required")
            : t("Cần đăng nhập Studio", "Studio sign-in required")}
        </h1>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {authorAccessRequired
            ? requestSent
              ? t(
                  "Yêu cầu đã được gửi. Quản trị viên sẽ duyệt tài khoản trước khi bạn có thể vào NovelOS Studio.",
                  "Your request was sent. An administrator will review the account before you can enter NovelOS Studio.",
                )
              : t(
                  "Tài khoản hiện tại đang ở quyền reader. Gửi yêu cầu để quản trị viên xét duyệt quyền tác giả.",
                  "This account currently has reader access. Send a request for an administrator to review author access.",
                )
            : t(
                "NovelOS Studio chỉ dành cho editor và admin. Hãy đăng nhập bằng tài khoản đã được cấp quyền.",
                "NovelOS Studio is available only to editors and admins. Sign in with an authorized account.",
              )}
        </p>

        {authorAccessRequired ? (
          <>
            <button
              type="button"
              onClick={() => void requestAuthorAccess()}
              disabled={authorRequestState === "sending" || requestSent}
              className="mt-6 inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {authorRequestState === "sending" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {requestSent
                ? t("Đã gửi yêu cầu", "Request sent")
                : authorRequestState === "sending"
                  ? t("Đang gửi…", "Sending…")
                  : t("Gửi yêu cầu trở thành tác giả", "Request author access")}
            </button>
            {authorRequestState === "error" ? (
              <p className="mt-3 text-sm text-destructive">
                {authorRequestError || t("Không thể gửi yêu cầu.", "Could not send request.")}
              </p>
            ) : null}
          </>
        ) : (
          <AppLink
            href={createSignInHref(returnTo)}
            className="mt-6 inline-flex min-h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
          >
            {t("Về màn hình đăng nhập", "Back to sign in")}
          </AppLink>
        )}
      </section>
    </main>
  );
});
