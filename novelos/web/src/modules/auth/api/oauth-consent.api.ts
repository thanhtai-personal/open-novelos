import { authenticatedApiRequest, initializeAuth, startGoogleOAuth } from "@/modules/auth/infrastructure/auth.gateway";
import type { AuthorizationResponse } from "@/modules/auth/domain/oauth-consent.types";

export const oauthConsentApi = {
  initializeAuth,
  details(authorizationId: string) {
    return authenticatedApiRequest<AuthorizationResponse>(`/auth/oauth/authorizations/${encodeURIComponent(authorizationId)}`);
  },
  decide(authorizationId: string, decision: "approve" | "deny") {
    return authenticatedApiRequest<{ redirect_url: string }>(
      `/auth/oauth/authorizations/${encodeURIComponent(authorizationId)}/${decision}`,
      { method: "POST" },
    );
  },
  signIn(returnTo: string) {
    return startGoogleOAuth(returnTo);
  },
};
