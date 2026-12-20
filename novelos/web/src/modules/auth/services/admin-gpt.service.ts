import { adminGptApi } from "@/modules/auth/api/admin-gpt.api";

export const adminGptService = {
  listKeys: adminGptApi.listKeys,
  createKey: adminGptApi.createKey,
  revokeKey: adminGptApi.revokeKey,
  privateArtifact: adminGptApi.privateArtifact,
};
