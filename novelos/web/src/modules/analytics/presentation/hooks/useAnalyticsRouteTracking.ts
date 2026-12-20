import { useEffect, useRef, useState } from 'react';
import { useRouterState } from '@tanstack/react-router';
import { isCloudProjectId } from '@/modules/cloud-workspace/domain/workspace-mode.mjs';
import {
  shouldTrackProjectOpen,
  type ProjectOpenTrackingKey,
} from '@/modules/analytics/domain/analytics-route-policy.mjs';
import {
  ANALYTICS_CONSENT_CHANGED_EVENT,
  analyticsClient,
} from '@/modules/analytics/services/analytics.service';

export function useAnalyticsRouteTracking() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const lastTracked = useRef('');
  const lastProjectTrack = useRef<ProjectOpenTrackingKey | null>(null);
  const [consentRevision, setConsentRevision] = useState(0);

  useEffect(() => {
    const refresh = () => setConsentRevision((current) => current + 1);
    window.addEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, refresh);
    return () => window.removeEventListener(ANALYTICS_CONSENT_CHANGED_EVENT, refresh);
  }, []);

  useEffect(() => {
    const key = `${pathname}:${consentRevision}`;
    if (lastTracked.current === key) return;
    lastTracked.current = key;

    const match = pathname.match(/^\/projects\/([^/]+)/u);
    if (!match) lastProjectTrack.current = null;
    if (pathname === '/') {
      analyticsClient.track('landing_viewed', { properties: {} });
      return;
    }
    if (!match) return;

    const projectId = safelyDecode(match[1]);
    if (!shouldTrackProjectOpen(lastProjectTrack.current, projectId, consentRevision)) return;

    lastProjectTrack.current = { projectId, consentRevision };
    analyticsClient.track('project_opened', {
      projectId,
      properties: {
        project_source: isCloudProjectId(projectId) ? 'cloud' : 'local',
      },
    });
  }, [consentRevision, pathname]);
}

function safelyDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
