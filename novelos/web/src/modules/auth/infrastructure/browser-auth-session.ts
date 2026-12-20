import type {
  BrowserAuthSession,
  BrowserAuthSnapshot,
} from "@/modules/auth/domain/auth.types";
import {
  publishAuthEvent,
  subscribeAuthEvents,
} from "@/modules/auth/infrastructure/auth-cross-tab";

let snapshot: BrowserAuthSnapshot = {
  status: "checking",
  session: null,
  error: null,
};
let bootstrapPromise: Promise<BrowserAuthSnapshot> | null = null;
let sessionGeneration = 0;
let subscribedToCrossTab = false;
const listeners = new Set<() => void>();

export function getBrowserAuthSnapshot(): BrowserAuthSnapshot {
  return snapshot;
}

export function getBrowserAuthSession(): BrowserAuthSession | null {
  return snapshot.status === "authenticated" ? snapshot.session : null;
}

export function subscribeBrowserAuth(listener: () => void): () => void {
  listeners.add(listener);
  ensureCrossTabSubscription();
  return () => listeners.delete(listener);
}

export function ensureBrowserAuthSession(): Promise<BrowserAuthSnapshot> {
  if (
    snapshot.status === "authenticated" ||
    snapshot.status === "anonymous" ||
    (snapshot.status === "denied" && snapshot.error !== "NETWORK_ERROR")
  ) {
    return Promise.resolve(snapshot);
  }
  if (bootstrapPromise) return bootstrapPromise;
  bootstrapPromise = refreshBrowserAuthSession({
    broadcastLogin: true,
  }).finally(() => {
    bootstrapPromise = null;
  });
  return bootstrapPromise;
}

export async function refreshBrowserAuthSession(
  options: { broadcastLogin?: boolean } = {},
): Promise<BrowserAuthSnapshot> {
  const generation = sessionGeneration;
  try {
    const response = await fetch("/api/auth/session", {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (response.ok) {
      const session = (await response.json()) as BrowserAuthSession;
      if (generation !== sessionGeneration) return snapshot;
      setSnapshot({ status: "authenticated", session, error: null });
      if (options.broadcastLogin) {
        publishAuthEvent("login");
      } else if (response.headers.get("X-NovelOS-Auth-Refresh") === "1") {
        publishAuthEvent("refresh");
      }
      return snapshot;
    }

    if (generation !== sessionGeneration) return snapshot;
    if (response.status === 401) {
      setSnapshot({ status: "anonymous", session: null, error: null });
    } else if (response.status === 403) {
      setSnapshot({
        status: "denied",
        session: null,
        error: "AUTH_SESSION_DENIED",
      });
    } else if (snapshot.status === "checking") {
      setSnapshot({
        status: "denied",
        session: null,
        error: "NETWORK_ERROR",
      });
    }
    return snapshot;
  } catch {
    if (generation !== sessionGeneration) return snapshot;
    if (snapshot.status === "checking" || snapshot.status === "denied") {
      setSnapshot({
        status: "denied",
        session: null,
        error: "NETWORK_ERROR",
      });
    }
    return snapshot;
  }
}

export function clearBrowserAuthSession(): void {
  sessionGeneration += 1;
  setSnapshot({ status: "anonymous", session: null, error: null });
}

function setSnapshot(next: BrowserAuthSnapshot): void {
  snapshot = next;
  for (const listener of listeners) listener();
}

function ensureCrossTabSubscription(): void {
  if (subscribedToCrossTab || typeof window === "undefined") return;
  subscribedToCrossTab = true;
  subscribeAuthEvents(() => {
    void refreshBrowserAuthSession();
  });
}
