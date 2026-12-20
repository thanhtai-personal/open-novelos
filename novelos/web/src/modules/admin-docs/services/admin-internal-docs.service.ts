import { getAdminInternalDocuments } from "@/modules/admin-docs/api/admin-internal-docs.api";

export const adminInternalDocsService = {
  list: getAdminInternalDocuments,
} as const;
