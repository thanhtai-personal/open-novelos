import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { useAnalyticsConsent } from "@/modules/analytics/presentation/hooks/useAnalyticsConsent";

const DEFAULT_MEASUREMENT_ID = "G-EXAMPLE123";
const GOOGLE_ANALYTICS_SCRIPT = "https://www.googletagmanager.com/gtag/js";

type AnalyticsWindow = Window & {
  dataLayer?: unknown[];
  gtag?: (...args: unknown[]) => void;
  __novelosGoogleAnalyticsLoaded?: boolean;
};

function getMeasurementId() {
  const configured = import.meta.env.VITE_GA_MEASUREMENT_ID?.trim();
  return configured || DEFAULT_MEASUREMENT_ID;
}

function isValidMeasurementId(value: string) {
  return /^G-[A-Z0-9]+$/i.test(value);
}

function hasDoNotTrackEnabled() {
  if (typeof navigator === "undefined") return false;

  const browser =
    typeof window === "undefined"
      ? undefined
      : (window as Window & { doNotTrack?: string });
  return (
    navigator.doNotTrack === "1" ||
    (navigator as Navigator & { msDoNotTrack?: string }).msDoNotTrack === "1" ||
    browser?.doNotTrack === "1"
  );
}

function ensureGoogleAnalytics(measurementId: string) {
  const browser = window as AnalyticsWindow;
  browser.dataLayer = browser.dataLayer || [];
  browser.gtag =
    browser.gtag ||
    ((...args: unknown[]) => {
      browser.dataLayer?.push(args);
    });

  if (browser.__novelosGoogleAnalyticsLoaded) return;

  const existingScript = document.querySelector<HTMLScriptElement>(
    `script[src^="${GOOGLE_ANALYTICS_SCRIPT}?id="]`,
  );
  if (existingScript) {
    browser.__novelosGoogleAnalyticsLoaded = true;
    return;
  }

  const script = document.createElement("script");
  script.async = true;
  script.src = `${GOOGLE_ANALYTICS_SCRIPT}?id=${encodeURIComponent(measurementId)}`;
  script.dataset.novelosAnalytics = "google-analytics";
  document.head.appendChild(script);
  browser.__novelosGoogleAnalyticsLoaded = true;
}

export function AnalyticsConsent() {
  const { translate } = useUiLanguage();
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const { consent, choose } = useAnalyticsConsent();
  const measurementId = getMeasurementId();

  useEffect(() => {
    if (
      consent !== "granted" ||
      !isValidMeasurementId(measurementId) ||
      hasDoNotTrackEnabled()
    ) {
      return;
    }

    const browser = window as AnalyticsWindow;
    ensureGoogleAnalytics(measurementId);
    browser.gtag?.("js", new Date());
    browser.gtag?.("config", measurementId, {
      anonymize_ip: true,
      send_page_view: false,
      page_path: pathname,
    });
  }, [consent, measurementId, pathname]);

  if (consent !== null) {
    return null;
  }

  return (
    <aside
      role="dialog"
      aria-label={translate("analytics.privacy")}
      className="fixed bottom-5 left-5 z-[70] min-h-[14.5rem] w-[min(30rem,calc(100vw-2.5rem))] rounded-xl border border-jade/20 bg-background/95 p-4 shadow-2xl backdrop-blur sm:min-h-0"
    >
      <p className="text-sm leading-6 text-foreground/85">
        {translate("analytics.description")}
      </p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          onClick={() => choose("denied")}
          className="rounded-md border border-sidebar-border px-3 py-2 text-xs text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
        >
          {translate("analytics.noThanks")}
        </button>
        <button
          type="button"
          onClick={() => choose("granted")}
          className="rounded-md bg-jade px-3 py-2 text-xs font-semibold text-jade-foreground transition-opacity hover:opacity-90"
        >
          {translate("analytics.allow")}
        </button>
      </div>
    </aside>
  );
}
