import { authenticatedApiRequest } from '@/modules/auth/infrastructure/auth.gateway';
import type { AnalyticsDashboard } from '@/modules/analytics/domain/analytics-dashboard.types';

export function getAdminAnalytics(query: {
  days?: number;
  from?: string;
  to?: string;
}) {
  const params = new URLSearchParams();
  if (query.days) params.set('days', String(query.days));
  if (query.from) params.set('from', query.from);
  if (query.to) params.set('to', query.to);
  const suffix = params.size ? `?${params.toString()}` : '';
  return authenticatedApiRequest<AnalyticsDashboard>(`/admin/analytics${suffix}`);
}
