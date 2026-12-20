import { useEffect, useSyncExternalStore } from "react";
import type { BrowserAuthSession } from "@/modules/auth/domain/auth.types";
import { browserSessionService } from "@/modules/auth/services/browser-session.service";

export function useBrowserSession<T = BrowserAuthSession>(selector?: () => T | null) {
  const snapshot = useSyncExternalStore(browserSessionService.subscribe, browserSessionService.getSnapshot, browserSessionService.getSnapshot);
  useEffect(() => { void browserSessionService.ensure(); }, []);
  const session = snapshot.status === "authenticated"
    ? (selector ? selector() : (snapshot.session as T))
    : null;
  return { snapshot, session, ready: snapshot.status !== "checking", setSession: () => undefined };
}
