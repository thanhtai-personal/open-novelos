import { useEffect, useState } from "react";
import type { AuthorizationConsentDetails } from "@/modules/auth/domain/oauth-consent.types";
import { oauthConsentService } from "@/modules/auth/services/oauth-consent.service";

export function useOAuthConsent() {
  const [details, setDetails] = useState<AuthorizationConsentDetails | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const authorizationId = typeof window === "undefined"
    ? ""
    : (new URLSearchParams(window.location.search).get("authorization_id") ?? "");

  useEffect(() => {
    let cancelled = false;
    void oauthConsentService.initialize()
      .then(async (session) => {
        if (cancelled) return;
        setSignedIn(Boolean(session));
        if (!session || !authorizationId) return;
        const next = await oauthConsentService.details(authorizationId);
        if (cancelled) return;
        if ("redirect_url" in next) {
          window.location.assign(next.redirect_url);
          return;
        }
        setDetails(next);
      })
      .catch((cause) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : "OAUTH_AUTHORIZATION_FAILED");
      });
    return () => { cancelled = true; };
  }, [authorizationId]);

  async function decide(decision: "approve" | "deny") {
    if (!authorizationId) return;
    setBusy(true);
    setError("");
    try {
      const result = await oauthConsentService.decide(authorizationId, decision);
      if (!result.redirect_url) throw new Error("OAUTH_REDIRECT_MISSING");
      window.location.assign(result.redirect_url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "OAUTH_AUTHORIZATION_FAILED");
      setBusy(false);
    }
  }

  function signIn() {
    return oauthConsentService.signIn(window.location.pathname + window.location.search);
  }

  return { authorizationId, details, signedIn, busy, error, decide, signIn };
}
