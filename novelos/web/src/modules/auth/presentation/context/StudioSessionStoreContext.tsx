import { createContext, useContext, useMemo, type ReactNode } from "react";
import { StudioSessionStore } from "@/modules/auth/state/studio-session.store";

const StudioSessionStoreContext = createContext<StudioSessionStore | null>(null);

export function StudioSessionStoreProvider({ children }: { children: ReactNode }) {
  const store = useMemo(() => new StudioSessionStore(), []);
  return (
    <StudioSessionStoreContext.Provider value={store}>
      {children}
    </StudioSessionStoreContext.Provider>
  );
}

export function useStudioSessionStore(): StudioSessionStore {
  const store = useContext(StudioSessionStoreContext);
  if (!store) throw new Error("STUDIO_SESSION_STORE_CONTEXT_MISSING");
  return store;
}
