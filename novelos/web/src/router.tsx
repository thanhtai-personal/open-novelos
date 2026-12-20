import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "@/routeTree.gen";
import novelOsMark from "@/assets/brand/novelos-mark-128.png";
import { translateMessage } from "@/shared/i18n/catalog";
import { DEFAULT_UI_LANGUAGE, normalizeUiLanguage } from "@/shared/i18n/locale-policy.mjs";

function PendingScreen() {
  const language = typeof document === "undefined"
    ? DEFAULT_UI_LANGUAGE
    : normalizeUiLanguage(document.documentElement.lang);
  return (
    <main
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="grid min-h-dvh place-items-center bg-background px-6 text-center"
    >
      <div className="grid justify-items-center gap-4">
        <img
          src={novelOsMark}
          alt=""
          width="128"
          height="128"
          loading="eager"
          className="h-20 w-20 animate-pulse object-contain"
        />
        <p className="text-sm text-muted-foreground">
          {translateMessage(language, "loading.system")}
        </p>
      </div>
    </main>
  );
}

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: false,
        // Author screens re-mount tabs often; 30s freshness stops refetch storms.
        staleTime: 30_000,
      },
    },
  });
  return createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPendingComponent: PendingScreen,
    defaultPendingMs: 250,
    defaultPendingMinMs: 500,
  });
};
