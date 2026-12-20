import {
  listOAuthGrants,
  revokeOAuthGrant,
} from "@/modules/auth/api/oauth-grants.api";

export const oauthGrantsService = {
  list: listOAuthGrants,
  revoke: revokeOAuthGrant,
} as const;
