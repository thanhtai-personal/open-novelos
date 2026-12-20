import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import type { AuthUser } from "@/modules/auth/domain/auth.types";
import { AUTHENTICATED_APP_HREF, friendlyAuthError, type AuthErrorCode } from "@/modules/auth/domain/auth-form-policy.mjs";
import { getOAuthReturnTo } from "@/modules/auth/domain/auth-session-policy.mjs";
import { authService } from "@/modules/auth/services/auth.service";
import { useBrowserSession } from "@/modules/auth/presentation/hooks/useBrowserSession";
import { useStudioSessionStore } from "@/modules/auth/presentation/context/StudioSessionStoreContext";
import { analyticsClient } from "@/modules/analytics/services/analytics.service";

type AuthView = "checking" | "anonymous" | "authenticated";
export function useHomeAuth() {
  const navigate = useNavigate();
  const studioSession = useStudioSessionStore();
  const { snapshot } = useBrowserSession();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [error, setError] = useState<AuthErrorCode | null>(null);
  const [busy, setBusy] = useState<"google" | "password" | "logout" | null>(null);
  const [signInOpen, setSignInOpen] = useState(false);
  const view: AuthView = snapshot.status === "checking" ? "checking" : snapshot.status === "authenticated" ? "authenticated" : "anonymous";

  useEffect(() => {
    if (snapshot.status === "authenticated") {
      studioSession.acceptVerifiedSession(snapshot.session, snapshot.session.user);
      setUser(snapshot.session.user);
      setSignInOpen(false);
      setError(null);
      return;
    }
    if (snapshot.status === "denied") setError(friendlyAuthError(new Error(snapshot.error)));
    if (snapshot.status !== "checking") {
      setUser(null);
      if (window.location.hash === "#auth") setSignInOpen(true);
    }
  }, [snapshot, studioSession]);

  async function continueWithGoogle() {
    setBusy("google"); setError(null);
    analyticsClient.track("landing_cta_clicked", { properties: { cta: "google_sign_in" } });
    analyticsClient.track("sign_in_started", { properties: { method: "google" } });
    const returnTo = getOAuthReturnTo(window.location.search);
    try { await authService.startGoogleOAuth(returnTo ?? undefined); } catch (cause) { setError(friendlyAuthError(cause)); setBusy(null); }
  }
  async function signInWithPassword(username: string, password: string): Promise<boolean> {
    setBusy("password"); setError(null);
    analyticsClient.track("sign_in_started", { properties: { method: "password" } });
    try {
      await authService.signInWithPassword(username.trim().toLowerCase(), password);
      analyticsClient.track("sign_in_completed", { properties: { method: "password" } });
      window.location.assign(getOAuthReturnTo(window.location.search) ?? AUTHENTICATED_APP_HREF);
      return true;
    } catch (cause) {
      setError(friendlyAuthError(cause));
      setBusy(null);
      return false;
    }
  }
  async function signOut() { setBusy("logout"); try { await authService.signOut(); } finally { setUser(null); setSignInOpen(false); setBusy(null); } }
  function openProjects() { analyticsClient.track("landing_cta_clicked", { properties: { cta: "open_novelos" } }); void navigate({ to: AUTHENTICATED_APP_HREF as "/" }); }
  function openSignIn() { if (view === "authenticated") { openProjects(); return; } setSignInOpen(true); }
  function closeSignIn() { setSignInOpen(false); if (window.location.hash === "#auth") window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`); }
  return { view, user, error, busy, signInOpen, actions: { openSignIn, closeSignIn, continueWithGoogle, signInWithPassword, signOut, openProjects } };
}
export type HomeAuthController = ReturnType<typeof useHomeAuth>;
