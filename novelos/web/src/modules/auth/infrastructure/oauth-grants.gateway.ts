import type { OAuthGrant } from "@/modules/auth/domain/oauth-grant.types";
import { authenticatedApiRequest } from "@/modules/auth/infrastructure/auth.gateway";

export function listOAuthGrants(): Promise<OAuthGrant[]> {
  return authenticatedApiRequest<OAuthGrant[]>("/auth/oauth/grants");
}

export function revokeOAuthGrant(clientId: string): Promise<{ ok: true }> {
  return authenticatedApiRequest<{ ok: true }>(
    `/auth/oauth/grants/${encodeURIComponent(clientId)}`,
    { method: "DELETE" },
  );
}
