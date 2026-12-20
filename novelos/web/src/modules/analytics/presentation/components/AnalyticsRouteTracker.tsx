import { useAnalyticsRouteTracking } from '@/modules/analytics/presentation/hooks/useAnalyticsRouteTracking';

export function AnalyticsRouteTracker() {
  useAnalyticsRouteTracking();
  return null;
}
