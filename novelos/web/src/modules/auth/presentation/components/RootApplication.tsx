import { QueryClientProvider } from "@tanstack/react-query";
import { HeadContent, Scripts } from "@tanstack/react-router";
import { Suspense, lazy, useEffect, type ReactNode } from "react";
import {
  requiresStudioAuthorization,
  shouldShowHelpAssistant,
} from "@/modules/auth/domain/studio-access-policy.mjs";
import { StudioSessionStoreProvider } from "@/modules/auth/presentation/context/StudioSessionStoreContext";
import { AnalyticsConsent } from "@/modules/analytics/presentation/components/AnalyticsConsent";
import { AnalyticsRouteTracker } from "@/modules/analytics/presentation/components/AnalyticsRouteTracker";
import { PwaApplicationController } from "@/modules/pwa/presentation/PwaApplicationController";
import { WorkspaceShellHost } from "@/modules/studio/presentation/components/WorkspaceShell";
import { KataStudioProductAttribution } from "@/shared/presentation/KataStudioProductAttribution";
import { LoadingScreen } from "@/shared/presentation/LoadingScreen";
import {
  UiLanguageProvider,
  type UiLanguage,
} from "@/shared/i18n/ui-language";
import type { QueryClient } from "@tanstack/react-query";
import { useDeferredAssistantMount } from "@/modules/auth/presentation/hooks/useDeferredAssistantMount";
import novelOsMark from "@/assets/brand/novelos-mark-128.png";
import appCss from "@/styles.css?url";

const VITE_PRELOAD_RECOVERY_SCRIPT = `
(() => {
  const recoveryKey = "novelos:vite-preload-reload-at";
  const recoveryWindowMs = 10000;

  window.addEventListener("vite:preloadError", (event) => {
    const now = Date.now();

    try {
      const lastReloadAt = Number(
        window.sessionStorage.getItem(recoveryKey) ?? "0",
      );

      if (
        Number.isFinite(lastReloadAt) &&
        now - lastReloadAt < recoveryWindowMs
      ) {
        return;
      }

      window.sessionStorage.setItem(recoveryKey, String(now));
    } catch {
      return;
    }

    event.preventDefault();
    window.location.reload();
  });
})();
`;

// Mirrors requiresStudioAuthorization() so the Studio palette is applied
// before first paint; RootApplication keeps it in sync on navigation.
const STUDIO_SURFACE_PUBLIC_PATHS = JSON.stringify([
  "/",
  "/auth/callback",
  "/oauth/consent",
  "/privacy",
  "/rules",
  "/support",
  "/terms",
]);

const THEME_BOOTSTRAP_SCRIPT = `
(() => {
  try {
    const path = window.location.pathname.replace(/\\/+$/, "") || "/";
    const isPublic = ${STUDIO_SURFACE_PUBLIC_PATHS}.includes(path) ||
      path === "/stories" || path.startsWith("/stories/");
    if (!isPublic) document.documentElement.dataset.surface = "studio";
  } catch {
    // Surface bootstrapping must never block route rendering.
  }

  if (window.location.pathname === "/") return;

  try {
    const storedTheme = window.localStorage.getItem("novelos.theme");
    const theme =
      storedTheme === "light" || storedTheme === "dark"
        ? storedTheme
        : window.matchMedia?.("(prefers-color-scheme: light)").matches
          ? "light"
          : "dark";
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  } catch {
    // Theme bootstrapping must never block route rendering.
  }
})();
`;

const StudioAccessGate = lazy(() =>
  import("@/modules/auth/presentation/components/StudioAccessGate").then(
    (module) => ({ default: module.StudioAccessGate }),
  ),
);
const AppHelpAssistant = lazy(() =>
  import("@/modules/help-assistant/presentation/components/AppHelpAssistant").then(
    (module) => ({ default: module.AppHelpAssistant }),
  ),
);

export function RootHtmlShell({
  initialLanguage,
  children,
}: {
  initialLanguage: UiLanguage;
  children: ReactNode;
}) {
  return (
    <html lang={initialLanguage}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <script
          dangerouslySetInnerHTML={{ __html: VITE_PRELOAD_RECOVERY_SCRIPT }}
        />
        <Scripts />
      </body>
    </html>
  );
}

export function RootApplication({
  queryClient,
  initialLanguage,
  pathname,
  returnTo,
  children,
}: {
  queryClient: QueryClient;
  initialLanguage: UiLanguage;
  pathname: string;
  returnTo: string;
  children: ReactNode;
}) {
  const assistantReady = useDeferredAssistantMount();
  const studioSurface = requiresStudioAuthorization(pathname);
  useEffect(() => {
    const root = document.documentElement;
    if (studioSurface) root.dataset.surface = "studio";
    else delete root.dataset.surface;
  }, [studioSurface]);
  return (
    <QueryClientProvider client={queryClient}>
      <UiLanguageProvider initialLanguage={initialLanguage}>
        <StudioSessionStoreProvider>
          {studioSurface ? (
            <Suspense fallback={<LoadingScreen />}>
              <StudioAccessGate pathname={pathname} returnTo={returnTo}>
                <WorkspaceShellHost pathname={pathname}>
                  {children}
                </WorkspaceShellHost>
              </StudioAccessGate>
            </Suspense>
          ) : (
            children
          )}
        </StudioSessionStoreProvider>
        <KataStudioProductAttribution />
        {assistantReady && shouldShowHelpAssistant(pathname) ? (
          <Suspense fallback={null}>
            <AppHelpAssistant />
          </Suspense>
        ) : null}
        <AnalyticsRouteTracker />
        <AnalyticsConsent />
        <PwaApplicationController />
      </UiLanguageProvider>
    </QueryClientProvider>
  );
}

