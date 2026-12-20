import { authenticatedApiBlob, authenticatedApiRequest } from "@/modules/auth/infrastructure/auth.gateway";
import type { AdminGptKey } from "@/modules/auth/domain/admin-gpt.types";

export const adminGptApi = {
  listKeys() {
    return authenticatedApiRequest<AdminGptKey[]>("/admin/gpt-api-keys");
  },
  createKey() {
    return authenticatedApiRequest<AdminGptKey & { apiKey: string }>("/admin/gpt-api-keys", {
      method: "POST",
      body: JSON.stringify({ label: "GPTs - Trợ lý admin", expiresInDays: 90 }),
    });
  },
  revokeKey(id: string) {
    return authenticatedApiRequest(`/admin/gpt-api-keys/${encodeURIComponent(id)}/revoke`, {
      method: "POST",
      body: "{}",
    });
  },
  privateArtifact(id: string) {
    return authenticatedApiBlob(`/admin/private-artifacts/${encodeURIComponent(id)}`);
  },
};
