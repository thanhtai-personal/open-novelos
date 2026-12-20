import {
  QueryClient,
  type QueryClient as QueryClientType,
} from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useRouterState,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import {
  RootApplication,
  RootHtmlShell,
} from "@/modules/auth/presentation/components/RootApplication";
import { getInitialUiLanguage } from "@/shared/i18n/ui-language.functions";
import type { UiLanguage } from "@/shared/i18n/ui-language";
import appCss from "@/styles.css?url";

export const Route = createRootRouteWithContext<{
  queryClient: QueryClientType;
}>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "NovelOS · Story Operating System" },
      {
        name: "description",
        content:
          "Plan, write, and govern long-form stories without losing context.",
      },
      { name: "application-name", content: "NovelOS" },
      { name: "theme-color", content: "#0b1020" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200",
      },
      { rel: "icon", href: "/icons/novelos-mark.png", type: "image/png" },
      { rel: "apple-touch-icon", href: "/icons/novelos-mark.png", type: "image/png" },
      { rel: "manifest", href: "/manifest.webmanifest" },
    ],
  }),
  loader: () => getInitialUiLanguage(),
  shellComponent: RootShell,
  component: RootRouteContent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <RootHtmlShell initialLanguage={Route.useLoaderData()}>
      {children}
    </RootHtmlShell>
  );
}

function RootRouteContent() {
  const { queryClient } = Route.useRouteContext();
  const initialLanguage = Route.useLoaderData() as UiLanguage;
  const location = useRouterState({
    select: (state) => state.location,
  });
  return (
    <RootApplication
      queryClient={queryClient}
      initialLanguage={initialLanguage}
      pathname={location.pathname}
      returnTo={location.href}
    >
      <Outlet />
    </RootApplication>
  );
}
