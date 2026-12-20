export type AuthorizationConsentDetails = {
  authorization_id: string;
  redirect_uri: string;
  client: { id: string; logo_uri?: string; name: string; uri: string };
  scope: string;
  user: { email: string; id: string };
};

export type AuthorizationResponse = AuthorizationConsentDetails | { redirect_url: string };
