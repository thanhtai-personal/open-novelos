export type OAuthGrant = {
  client: {
    id: string;
    logo_uri?: string;
    name: string;
    uri: string;
  };
  granted_at: string;
  scopes: string[];
};
