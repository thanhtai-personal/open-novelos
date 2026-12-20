import { useQuery } from '@tanstack/react-query';
import { adminInternalDocsService } from '@/modules/admin-docs/services/admin-internal-docs.service';

export function useAdminInternalDocuments(enabled: boolean) {
  return useQuery({
    queryKey: ['admin', 'internal-docs'],
    queryFn: adminInternalDocsService.list,
    enabled,
    staleTime: 5 * 60 * 1000,
  });
}
