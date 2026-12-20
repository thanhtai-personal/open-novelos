import { useCallback, useEffect, useState } from 'react';
import {
  readAnalyticsConsent,
  setAnalyticsConsent,
} from '@/modules/analytics/services/analytics.service';

type Consent = 'granted' | 'denied';

export function useAnalyticsConsent() {
  const [consent, setConsent] = useState<Consent | null>(null);

  useEffect(() => {
    setConsent(readAnalyticsConsent());
  }, []);

  const choose = useCallback((value: Consent) => {
    setAnalyticsConsent(value);
    setConsent(value);
  }, []);

  return { consent, choose };
}
