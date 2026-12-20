import { useCallback } from 'react';
import { analyticsClient } from '@/modules/analytics/services/analytics.service';
import type {
  AnalyticsEventName,
  AnalyticsTrackOptions,
} from '@/modules/analytics/domain/analytics.events';

export function useAnalyticsTrack() {
  return useCallback(
    <Name extends AnalyticsEventName>(
      name: Name,
      options: AnalyticsTrackOptions<Name>,
    ) => analyticsClient.track(name, options),
    [],
  );
}
