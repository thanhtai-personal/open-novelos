import { authenticatedApiRequest } from '@/modules/auth/infrastructure/auth.gateway';
import type { AdminInternalDocumentsResponse } from '@/modules/admin-docs/domain/admin-internal-docs.types';

export function getAdminInternalDocuments() {
  return authenticatedApiRequest<AdminInternalDocumentsResponse>('/admin/internal-docs');
}
