import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AnalyticsDashboard,
  AnalyticsRangePreset,
} from '@/modules/analytics/domain/analytics-dashboard.types';
import { analyticsRangeKey, validateAnalyticsCustomRange } from '@/modules/analytics/domain/admin-analytics-range.mjs';
import { getAdminAnalytics } from '@/modules/analytics/services/analytics.service';

export function useAdminAnalytics(enabled: boolean) {
  const [dashboard, setDashboard] = useState<AnalyticsDashboard | null>(null);
  const [preset, setPreset] = useState<AnalyticsRangePreset>(30);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successfulRangeKey, setSuccessfulRangeKey] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const validationIssue = preset === 'custom' ? validateAnalyticsCustomRange(from, to) : null;
  const currentRangeKey = analyticsRangeKey(preset, from, to);
  const showingPreviousRange = Boolean(dashboard && successfulRangeKey !== currentRangeKey);

  const load = useCallback(async () => {
    // Selecting an incomplete or reversed date window never sends an API request.
    if (!enabled || validationIssue) {
      setLoading(false);
      return;
    }
    const requestId = ++requestSequence.current;
    setLoading(true);
    setError('');
    try {
      const next = await getAdminAnalytics(
        preset === 'custom'
          ? {
              from: new Date(`${from}T00:00:00.000Z`).toISOString(),
              to: new Date(`${to}T23:59:59.999Z`).toISOString(),
            }
          : { days: preset },
      );
      if (requestId !== requestSequence.current) return;
      setDashboard(next);
      setSuccessfulRangeKey(currentRangeKey);
    } catch (cause) {
      if (requestId !== requestSequence.current) return;
      setError(
        cause instanceof Error ? cause.message : 'ANALYTICS_DASHBOARD_FAILED',
      );
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, [enabled, from, preset, to, validationIssue, currentRangeKey]);

  useEffect(() => {
    void load();
    return () => {
      requestSequence.current += 1;
    };
  }, [load]);

  return {
    dashboard,
    preset,
    setPreset,
    from,
    setFrom,
    to,
    setTo,
    loading,
    error,
    validationIssue,
    showingPreviousRange,
    load,
  };
}
