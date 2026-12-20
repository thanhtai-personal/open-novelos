import { useCallback, useEffect, useState } from "react";
import type { OAuthGrant } from "@/modules/auth/domain/oauth-grant.types";
import { oauthGrantsService } from "@/modules/auth/services/oauth-grants.service";

const DEFAULT_CHATGPT_APP_URL = "https://chatgpt.com/plugins";

export function useAuthorChatGptApp() {
  const [grants, setGrants] = useState<OAuthGrant[]>([]);
  const [loading, setLoading] = useState(true);
  const [revokingClientId, setRevokingClientId] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setGrants(await oauthGrantsService.list());
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "OAUTH_GRANTS_LOAD_FAILED",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function revoke(clientId: string) {
    setRevokingClientId(clientId);
    setError("");
    try {
      await oauthGrantsService.revoke(clientId);
      setGrants((current) =>
        current.filter((grant) => grant.client.id !== clientId),
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "OAUTH_GRANT_REVOKE_FAILED",
      );
    } finally {
      setRevokingClientId("");
    }
  }

  return {
    appUrl:
      import.meta.env.VITE_NOVELOS_CHATGPT_APP_URL || DEFAULT_CHATGPT_APP_URL,
    error,
    grants,
    loading,
    revoke,
    revokingClientId,
  };
}
