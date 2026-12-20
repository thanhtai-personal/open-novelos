import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { AUTHENTICATED_APP_HREF, friendlyAuthError, type AuthErrorCode } from "@/modules/auth/domain/auth-form-policy.mjs";
import { authService } from "@/modules/auth/services/auth.service";
import { useStudioSessionStore } from "@/modules/auth/presentation/context/StudioSessionStoreContext";
import { analyticsClient } from "@/modules/analytics/services/analytics.service";

export function useOAuthCallback() {
  const navigate = useNavigate();
  const studioSession = useStudioSessionStore();
  const [error, setError] = useState<AuthErrorCode | null>(null);

  useEffect(() => {
    let active = true;
    authService
      .completeGoogleOAuth()
      .then((result) => {
        if (!result.session || !result.user) throw new Error("AUTH_SESSION_MISSING");
        studioSession.acceptVerifiedSession(result.session, result.user);
        analyticsClient.track("sign_in_completed", {
          properties: { method: "google" },
        });
        return navigate({ to: AUTHENTICATED_APP_HREF as "/", replace: true });
      })
      .catch((cause) => {
        if (active) setError(friendlyAuthError(cause));
      });
    return () => {
      active = false;
    };
  }, [navigate, studioSession]);

  return { error };
}
