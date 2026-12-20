import { createContext, useContext, useEffect, useMemo, type ReactNode } from "react";
import { StudioUiStore } from "@/modules/studio/state/studio-ui.store";

const StudioUiStoreContext = createContext<StudioUiStore | null>(null);

export function StudioUiStoreProvider({ projectId, children }: { projectId: string; children: ReactNode }) {
  const store = useMemo(() => new StudioUiStore(projectId), [projectId]);
  useEffect(() => store.restorePersistedState(), [store]);
  return <StudioUiStoreContext.Provider value={store}>{children}</StudioUiStoreContext.Provider>;
}

export function useStudioUiStore() {
  const store = useContext(StudioUiStoreContext);
  if (!store) throw new Error("StudioUiStoreProvider is missing.");
  return store;
}
