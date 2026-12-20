export type AuthCrossTabEventKind = "login" | "logout" | "refresh";

const CHANNEL_NAME = "novelos-auth";
const STORAGE_KEY = "novelos.auth.event";
const SAME_TAB_EVENT = "novelos:auth-session-changed";

type EventPayload = { id: string; kind: AuthCrossTabEventKind };

export function publishAuthEvent(kind: AuthCrossTabEventKind): void {
  if (typeof window === "undefined") return;
  const payload: EventPayload = { id: crypto.randomUUID(), kind };
  window.dispatchEvent(new CustomEvent(SAME_TAB_EVENT, { detail: payload }));
  try {
    const channel = new BroadcastChannel(CHANNEL_NAME);
    channel.postMessage(payload);
    channel.close();
  } catch {
    // BroadcastChannel is optional; storage events remain the fallback.
  }
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(payload)); } catch { /* private mode */ }
}

export function subscribeAuthEvents(listener: (kind: AuthCrossTabEventKind) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const seen = new Set<string>();
  const consume = (payload: unknown) => {
    if (!payload || typeof payload !== "object") return;
    const event = payload as Partial<EventPayload>;
    if (!event.id || !event.kind || seen.has(event.id)) return;
    if (!["login", "logout", "refresh"].includes(event.kind)) return;
    seen.add(event.id);
    listener(event.kind as AuthCrossTabEventKind);
  };
  const sameTab = (event: Event) => consume((event as CustomEvent).detail);
  const storage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY || !event.newValue) return;
    try { consume(JSON.parse(event.newValue)); } catch { /* ignore malformed non-secret event */ }
  };
  window.addEventListener(SAME_TAB_EVENT, sameTab);
  window.addEventListener("storage", storage);
  let channel: BroadcastChannel | null = null;
  try { channel = new BroadcastChannel(CHANNEL_NAME); channel.onmessage = (event) => consume(event.data); } catch { channel = null; }
  return () => {
    window.removeEventListener(SAME_TAB_EVENT, sameTab);
    window.removeEventListener("storage", storage);
    channel?.close();
  };
}
