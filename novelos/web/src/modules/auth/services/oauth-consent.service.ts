import { oauthConsentApi } from "@/modules/auth/api/oauth-consent.api";

export const oauthConsentService = {
  initialize: oauthConsentApi.initializeAuth,
  details: oauthConsentApi.details,
  decide: oauthConsentApi.decide,
  signIn: oauthConsentApi.signIn,
};
